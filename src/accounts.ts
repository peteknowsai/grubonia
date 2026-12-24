// The real town: people with real emails, kept in a database of their own. Accounts and sessions live in Convex (convex/).
// Nobody can order or pay here. REAL below is everything the server will do.
import { MENU, PLACES } from '../public/settings.js';
import { emailOf, first, guardFrom, limit, newCook, nightView, random, sha, text, tokenOf } from './api.ts';
import { Oops, type Row, type Town } from './town.ts';

/** Anything not on this list is refused, so nothing real can be ordered, sold or charged until it's added here. */
export const REAL: Record<string, string[]> = {
  GET: ['town', 'kitchen', 'labels'],
  POST: ['code', 'place', 'leave', 'sign-in', 'sign-out', 'kitchen/dish', 'kitchen/class', 'kitchen/applied', 'kitchen/number', 'kitchen/meat'],
};

type Account = { id: string; email: string };
const loopback = (url: string) => ['localhost', '127.0.0.1'].includes(new URL(url).hostname);
async function convex<T>(t: Town, name: string, args: Row): Promise<T> {
  const { CONVEX_URL: base, AUTH_SECRET: secret } = t.settings;
  try {
    if (!base || !secret || (!loopback(base) && !base.startsWith('https://'))) throw new Error('Accounts aren’t set up');
    const r = await fetch(base + '/api/mutation', { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(10_000), headers: { 'content-type': 'application/json' }, body: JSON.stringify({ path: 'accounts:' + name, args: { ...args, secret }, format: 'json' }) });
    const out = await r.json() as { status: string; value: T };
    if (out.status !== 'success') throw new Error('Accounts said no to ' + name);
    return out.value;
  } catch (e) { console.error((e as Error).message); throw new Oops('We can’t check who you are right now. Try again in a minute.', 503); }
}
async function hashCode(t: Town, email: string, code: string) {
  const enc = new TextEncoder(), key = await crypto.subtle.importKey('raw', enc.encode(t.settings.AUTH_SECRET ?? ''), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(`signin:${email}:${code}`)))].map(x => x.toString(16).padStart(2, '0')).join('');
}
function sixDigits() {
  const n = new Uint32Array(1);
  do crypto.getRandomValues(n); while (n[0] >= 4_294_000_000); // so every code is as likely as the next
  return String(n[0] % 1_000_000).padStart(6, '0');
}

/** Emails a code. On this Mac nothing is sent: the screen shows it instead. */
export async function sendCode(t: Town, body: Row, from: string, url: URL) {
  const email = emailOf(body.email), { CONVEX_URL, SHOW_CODES, RESEND_API_KEY, MAIL_FROM } = t.settings;
  const practice = SHOW_CODES === '1' && loopback(url.href) && loopback(CONVEX_URL ?? 'https://none');
  if (!practice && !(RESEND_API_KEY && MAIL_FROM)) throw new Oops('We can’t send email right now. Try again later.', 503);
  guardFrom(t, from);
  // Everyone's codes together, so nobody can use us to flood strangers. Counted before anything's awaited, and given back if none was made.
  // shortcut: a busy hour hits it too, raise it when Paonia does
  const hour = limit(t, 'codes', 60, 60);
  const code = sixDigits(); let wait = -1;
  try { wait = await convex<number>(t, 'issue', { email, codeHash: await hashCode(t, email, code) }); }
  finally { if (wait) t.all("UPDATE tries SET n=n-1 WHERE k='codes' AND until=?", hour); }
  if (wait) throw new Oops(wait > 60 ? `That’s a lot of codes. Try again in ${Math.ceil(wait / 60)} minutes.` : `We just sent one. You can ask again in ${wait} seconds.`, 429);
  if (practice) return { practice: code };
  const sent = await fetch('https://api.resend.com/emails', {
    method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(9000), headers: { authorization: 'Bearer ' + RESEND_API_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({ from: MAIL_FROM, to: [email], subject: `${code} is your Grubonia code`, text: `Your Grubonia code is ${code}. It works for ten minutes.\n\nDidn’t ask for it? You can ignore this.` }),
  }).catch(() => null);
  if (!sent?.ok) throw new Oops('That email didn’t send. Check the address and try again in a minute.', 503);
  return {};
}

const wanted = (body: Row) => ({ dish: text(body.dish, 40, 'What’s the dish called?', 1, 'dish'), name: text(body.name, 60, 'What’s your name?', 1, 'name') });
/** Gives them one of the five places. False if they went while this person was typing. */
export function takePlace(t: Town, me: Row, body: Row) {
  const { dish, name } = wanted(body);
  return t.tx(() => {
    if (t.one('SELECT 1 FROM cooks WHERE user_id=?', me.id)) return true;
    if (t.one('SELECT count(*) n FROM cooks')!.n >= PLACES.length) return false;
    t.all('UPDATE users SET name=? WHERE id=?', name, me.id);
    newCook(t, { ...me, name, phone: me.email }, dish, MENU.min);
    return true;
  });
}

/** Checks the code, then signs them in. A dish and a name along with it also take a place. */
export async function enter(t: Town, body: Row, from: string) {
  const email = emailOf(body.email), code = String(body.code ?? '').replace(/\D/g, '');
  if (body.dish !== undefined) wanted(body); // before the code is used up
  guardFrom(t, from);
  const token = random(), hash = await sha(token), was = ended;
  let a = code.length === 6 ? await convex<Account | null>(t, 'verify', { email, codeHash: await hashCode(t, email, code), secretHash: hash }) : null;
  if (a && was !== ended) a = await live(t, hash);
  if (!a) throw new Oops('That code didn’t work. Check it, or send a new one.', 400, { field: 'code' });
  const me = person(t, a);
  return { token, me: me.id as number, full: body.dish !== undefined && !takePlace(t, me, body) };
}
const person = (t: Town, a: Account): Row => t.one('SELECT * FROM users WHERE account=?', a.id) ?? t.one("INSERT INTO users(name, email, account, sample) VALUES('',?,?,0) RETURNING *", a.email, a.id)!;

let ended = 0; // goes up whenever a session ends, so an answer already on its way can't bring it back
async function live(t: Town, hash: string): Promise<Account | null> {
  for (;;) { const was = ended, a = await convex<Account | null>(t, 'who', { secretHash: hash }); if (was === ended) return a; }
}
const known = new Map<string, { a: Account; until: number }>(); // a minute's memory, so an open page doesn't ask Convex every few seconds
export async function whoIsReal(t: Town, req: Request) {
  const token = tokenOf(req);
  if (!token) return;
  const hash = await sha(token), had = known.get(hash);
  if (had && had.until > Date.now()) return t.one('SELECT * FROM users WHERE account=?', had.a.id);
  known.delete(hash);
  const a = await live(t, hash);
  if (!a) return;
  if (known.size > 500) known.clear();
  known.set(hash, { a, until: Date.now() + 60_000 });
  return person(t, a);
}
export async function goodbye(t: Town, req: Request, me: Row | undefined, forget: boolean) {
  const token = tokenOf(req), hash = token && await sha(token);
  if (forget && !me) throw new Oops('Sign in first.', 401);
  if (!me) return; // nothing to end, and a stranger mustn't make everyone else's lookups start over
  // By account, never by user id: SQLite gives a deleted person's id to the next one.
  const drop = () => {
    ended++;
    if (hash) known.delete(hash);
    if (!forget) return;
    for (const [k, v] of known) if (v.a.id === me!.account) known.delete(k);
    t.tx(() => { t.all('DELETE FROM cooks WHERE user_id IN (SELECT id FROM users WHERE account=?)', me!.account); t.all('DELETE FROM users WHERE account=?', me!.account); });
  };
  drop(); // ours first, so losing Convex's answer can't leave a place nobody can give up
  try { if (forget) await convex(t, 'forget', { account: me!.account }); else if (hash) await convex(t, 'signOut', { secretHash: hash }); }
  catch (e) { throw forget ? new Oops('Your dish and papers are gone, but we couldn’t finish deleting your email. Try again in a minute.', 409) : e; }
  finally { drop(); } // and again, for anything another tab put back meanwhile
}

/** What the real town's screens get. People go by their account here, because row ids get used again.
 *  Strangers see a cook's first name and dish, which the form tells them. */
export function realTown(t: Town, me?: Row) {
  const cooks = t.all('SELECT id, user_id, cook, dish FROM cooks ORDER BY rowid');
  const own = me && cooks.find(c => c.user_id === me.id);
  return {
    real: true, now: t.now(), night: nightView(t.night()!), dishes: [], pay: 'off', cards: {}, private: t.privateCopy, places: cooks.map(c => ({ cook: c.cook, dish: c.dish, mine: c === own })),
    me: me ? { id: me.account, name: me.name ? first(me.name) : '', email: me.email, address: '', card: '', rider: false, cook: own ? { id: own.id, cook: own.cook } : null, plate: false, asked: [] } : null,
  };
}
