// Who may see and do what. Every read and write is limited to the person signed in.
import { COUNTY, DISHES, LINKS, MENU, NIGHT, SAMPLES_ONLY } from '../public/settings.js';
import { desk } from './desk.ts';
import { PRETEND_CARDS } from './pretend.ts';
import { checkAt, chooseBy, closeAt, dateOf, longDay, monthName, nightAfter, shortDay } from './time.ts';
import { REAL, enter, goodbye, realTown, sendCode, takePlace, whoIsReal } from './accounts.ts';
import { Oops, launchDish, regEnds, type Row, type Town } from './town.ts';

const enc = new TextEncoder();
const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b as ArrayBuffer)].map(x => x.toString(16).padStart(2, '0')).join('');
export const random = () => hex(crypto.getRandomValues(new Uint8Array(32)));
export const sha = async (s: string) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
export const hashPass = async (pass: string, salt: string) =>
  hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: 100_000 }, await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveBits']), 256));
export const newSalt = random;

export const text = (v: unknown, max: number, what = '', min = 1, field = '') => {
  const s = typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '';
  if (s.length < min || s.length > max) throw new Oops(what || 'Something’s missing.', 400, { field });
  return s;
};
const whole = (v: unknown, low: number, high: number, what = 'That number doesn’t work.', field = '') => {
  if (!Number.isInteger(v) || (v as number) < low || (v as number) > high) throw new Oops(what, 400, { field });
  return v as number;
};
const phoneOf = (v: unknown) => {
  const d = String(v ?? '').replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
  if (d.length !== 10) throw new Oops('That phone number needs ten digits.', 400, { field: 'phone' });
  if (SAMPLES_ONLY && !/^\d{3}55501\d\d$/.test(d)) throw new Oops('This is a practice run. Use a made-up 555-01 number, like 970-555-0123.', 400, { field: 'phone' });
  return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
};
export const emailOf = (v: unknown) => {
  const s = typeof v === 'string' ? v.trim().toLowerCase() : '';
  if (s.length > 254 || !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(s)) throw new Oops('That email doesn’t look right.', 400, { field: 'email' });
  return s;
};
export const first = (name: string) => name.split(' ')[0];

// ---- Sessions ----

const COOKIE = 'grubonia';
const WEEK = 7 * 86_400_000;
export async function signIn(t: Town, userId: number, secure: boolean) {
  const token = random();
  t.all('INSERT INTO sessions VALUES(?,?,?)', await sha(token), userId, Date.now() + WEEK);
  return cookie(token, WEEK, secure);
}
const cookie = (token: string, ms: number, secure: boolean) => `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${ms / 1000}${secure ? '; Secure' : ''}`;
export const tokenOf = (req: Request) => req.headers.get('cookie')?.match(new RegExp(`(?:^|; )${COOKIE}=([0-9a-f]{64})`))?.[1];
const whoIs = async (t: Town, req: Request) => {
  const token = tokenOf(req);
  return token ? t.one('SELECT u.* FROM users u JOIN sessions s ON s.user_id=u.id WHERE s.token=? AND s.expires>?', await sha(token), Date.now()) : undefined;
};
/** Slows down guessing: eight tries a phone and sixty an address, every ten minutes. */
export function guard(t: Town, phone: string, from: string) {
  guardFrom(t, from);
  limit(t, 'phone ' + phone, 8);
}
/** One home's IPv6 is a whole /64, so that counts as one address. */
export const homeOf = (from: string) => {
  if (!from.includes(':') || from.includes('.')) return from;
  const [head, tail] = from.toLowerCase().split('::'), a = head ? head.split(':') : [], b = tail ? tail.split(':') : [];
  return [...a, ...tail === undefined ? [] : Array(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b].slice(0, 4).map(x => x.replace(/^0+(?=.)/, '')).join(':');
};
export function guardFrom(t: Town, from: string) {
  t.all('DELETE FROM tries WHERE until<?', Date.now());
  limit(t, 'from ' + homeOf(from), 60);
}
export function limit(t: Town, k: string, most: number, minutes = 10) {
  const { n, until } = t.one('INSERT INTO tries VALUES(?,1,?) ON CONFLICT(k) DO UPDATE SET n=n+1 RETURNING n, until', k, Date.now() + minutes * 60_000)!;
  if (n > most) throw new Oops(`Too many tries. Wait ${minutes === 60 ? 'an hour' : 'ten minutes'}.`, 429);
  return until as number;
}

// ---- What each person sees ----

const art = (c: Row) => {
  const d = launchDish(c);
  return { sticker: d?.sticker ?? null, face: DISHES.find(d => d.id === c.id)?.face ?? null, color: d?.color ?? null, ink: d?.ink ?? null, tilt: d?.tilt ?? 0, say: d?.say ?? '', inPost: d?.inPost };
};
const shortName = (c: Row) => launchDish(c)?.short ?? c.dish;
const allergens = (has: string) => /^none\b/i.test(has) ? '' : has;
export const nightView = (n: Row) => ({
  date: n.date, day: longDay(n.date), checked: !!n.checked, closed: !!n.closed, month: monthName(n.date),
  next: shortDay(nightAfter(n.date)), nextMonth: monthName(nightAfter(n.date)),
  short: shortDay(n.date), checkDay: longDay(dateOf(checkAt(n.date))), chooseDay: longDay(dateOf(chooseBy(n.date))), closeDay: longDay(dateOf(closeAt(n.date))),
  moved: n.moved_from ? { from: shortDay(n.moved_from), to: shortDay(n.date) } : null,
});
const dishView = (t: Town, r: Row) => ({
  id: r.id, menu: r.menu_id, cook: r.cook, full: r.full, dish: r.dish, short: shortName(r), price: r.menu_price, get: r.get, ing: r.ing, has: allergens(r.has), veganIng: r.vegan_ing, veganHas: r.vegan_has,
  min: r.menu_min, cap: r.menu_cap, sold: t.sold(r.menu_id), left: Math.max(0, r.menu_cap - t.taken(r.menu_id)), status: r.status, ...art(r),
});
const MENUS = `SELECT c.id, c.cook, c.full, m.dish, m.get, m.ing, m.has, m.vegan_ing, m.vegan_has, m.id menu_id, m.price menu_price, m.min menu_min, m.cap menu_cap, m.status
  FROM menus m JOIN cooks c ON c.id=m.cook_id WHERE m.id IN (SELECT max(id) FROM menus WHERE night_id=? GROUP BY cook_id)`;
const dishes = (t: Town, nightId: number) => {
  const order = (id: string) => { const i = DISHES.findIndex(d => d.id === id); return i < 0 ? 99 : i; };
  return t.all(MENUS, nightId).map(r => dishView(t, r)).sort((a, b) => order(a.id) - order(b.id));
};

function town(t: Town, me?: Row) {
  const n = t.night()!;
  const cook = me && t.one('SELECT id, cook FROM cooks WHERE user_id=?', me.id);
  return {
    now: t.now(), night: nightView(n), dishes: dishes(t, n.id), pay: t.pay.kind, cards: PRETEND_CARDS, private: t.privateCopy,
    me: me ? {
      id: me.id, name: first(me.name), address: me.address, card: me.card_name, rider: !!me.rider, cook: cook ?? null,
      plate: !!t.one("SELECT 1 FROM orders o JOIN lines l ON l.order_id=o.id WHERE o.user_id=? AND o.night_id=? AND l.status IN ('paid','asking','answering')", me.id, n.id),
      asked: t.all("SELECT c.cook FROM lines l JOIN orders o ON o.id=l.order_id JOIN menus m ON m.id=l.menu_id JOIN cooks c ON c.id=m.cook_id WHERE o.user_id=? AND l.status='asking'", me.id).map(r => r.cook),
    } : null,
  };
}

function track(t: Town, me: Row) {
  const last = t.one("SELECT max(night_id) id FROM orders WHERE user_id=? AND status='paid'", me.id)?.id;
  if (!last) return { orders: [] };
  const n = t.one('SELECT * FROM nights WHERE id=?', last)!;
  const orders = t.all("SELECT * FROM orders WHERE user_id=? AND night_id=? AND status='paid' ORDER BY id DESC", me.id, last).map(o => {
    const rows = t.all("SELECT l.*, m.status menu_status, m.min, c.id cook_id, c.cook, m.dish, c.address FROM lines l JOIN menus m ON m.id=l.menu_id JOIN cooks c ON c.id=m.cook_id WHERE l.order_id=? AND l.status!='failed' AND l.status!='held' ORDER BY l.id", o.id);
    const refunds = t.all('SELECT r.amount, r.status, r.why, l.id line FROM refunds r JOIN lines l ON l.id=r.line_id WHERE l.order_id=?', o.id);
    return {
      id: o.id, way: o.way, slot: o.slot, address: o.address, canTakeBack: !n.checked && o.id <= (n.moved_order ?? 0),
      lines: rows.filter(l => ['paid', 'asking', 'answering'].includes(l.status)).map(l => ({
        id: l.id, cookId: l.cook_id, cook: l.cook, short: shortName({ id: l.cook_id, dish: l.dish }), style: l.style, qty: l.qty, price: l.price, asking: l.status !== 'paid', menu: l.menu_status, need: l.menu_status === 'selling' && !n.checked ? l.min - t.sold(l.menu_id) : 0, ...art({ id: l.cook_id, dish: l.dish }),
        stage: l.done_at ? 5 : l.out_at ? 4 : l.packed_at ? (o.way === 'pickup' ? 4 : 3) : n.closed ? 2 : n.checked ? 1 : 0,
        // A pickup address shows from when orders close until the night's over, and only to the person picking up.
        ...(o.way === 'pickup' && n.closed && !n.done && l.status === 'paid' && !l.done_at ? { porch: l.address } : {}),
      })),
      swaps: rows.filter(l => l.from_line && l.status !== 'answering').map(l => {
        const old = rows.find(x => x.id === l.from_line)!;
        return { short: shortName({ id: l.cook_id, dish: l.dish }), cook: l.cook, more: l.qty * l.price - old.qty * old.price };
      }),
      back: refunds.map(r => {
        const l = rows.find(x => x.id === r.line)!;
        return { amount: r.amount, cook: l.cook, short: shortName({ id: l.cook_id, dish: l.dish }), why: r.why, done: r.status === 'done' };
      }),
    };
  });
  return { night: nightView(n), current: !n.done, tonight: dateOf(t.now()) === n.date, orders, options: n.closed ? [] : dishes(t, n.id).filter(d => d.status === 'on' && d.left > 0) };
}

/** The menu a cook's screens are about: tonight's if they're on it, else the latest one. */
const menuOf = (t: Town, c: Row) => {
  const n = t.night()!;
  return t.one("SELECT m.* FROM menus m JOIN nights n ON n.id=m.night_id WHERE m.cook_id=? ORDER BY m.night_id=? AND m.status!='off' DESC, n.date DESC, m.id DESC LIMIT 1", c.id, n.id);
};
/** The whole night's money for this cook, a menu they took down and put back included. */
function books(t: Town, m: Row) {
  const all = 'menu_id IN (SELECT id FROM menus WHERE night_id=? AND cook_id=?)';
  const p = t.one('SELECT coalesce(sum(amount*taken),0) got, coalesce(sum(fee*taken),0) fees, coalesce(sum(CASE WHEN status=\'void\' THEN amount*taken ELSE 0 END),0) undone FROM payments WHERE ' + all, m.night_id, m.cook_id)!;
  const back = p.undone + t.one('SELECT coalesce(sum(r.amount),0) n FROM refunds r JOIN lines l ON l.id=r.line_id WHERE l.' + all, m.night_id, m.cook_id)!.n;
  return { got: p.got, back, fees: p.fees, spent: m.spent, plates: t.sold(m.id), kept: p.got - back - p.fees - (m.spent ?? 0) };
}
function kitchen(t: Town, c: Row) {
  const n = t.night()!, m = menuOf(t, c), night = m && t.one('SELECT * FROM nights WHERE id=?', m.night_id)!;
  const sold = m ? t.sold(m.id) : 0;
  const { user_id, account, customer, ...own } = c as Row;
  const past = t.one("SELECT m.*, n.date FROM menus m JOIN nights n ON n.id=m.night_id WHERE m.cook_id=? AND n.closed=1 AND m.status='on' ORDER BY n.date DESC LIMIT 1", c.id);
  const money = past ?? m;
  const canOpen = !m || (m.status === 'off' && night!.id === n.id && !n.checked) || (!!n.checked && !t.one('SELECT 1 FROM menus m JOIN nights n ON n.id=m.night_id WHERE m.cook_id=? AND n.date>?', c.id, n.date)) || !!night!.done;
  return {
    cook: { ...own, short: shortName(c), ...art(c), regEnds: regEnds(c.reg_on) }, missing: t.missing(c, paperDate(t, c)), links: LINKS, today: dateOf(t.now()), bankIsPretend: t.pay.kind === 'pretend',
    canOpen, opensFor: shortDay(t.nextOpen()),
    night: night ? nightView(night) : nightView(n),
    menu: m ? {
      status: m.status, min: m.min, cap: m.cap, price: m.price, sold, taken: t.taken(m.id), tonight: dateOf(t.now()) === night!.date, over: !!night!.done,
      orders: t.all("SELECT o.id, l.id line, u.name, o.way, o.slot, l.style, l.qty, l.packed_at, l.out_at, l.done_at FROM lines l JOIN orders o ON o.id=l.order_id JOIN users u ON u.id=o.user_id WHERE l.menu_id=? AND l.status='paid' ORDER BY o.slot, u.name, o.id", m.id)
        .map(o => ({ id: o.id, line: o.line, name: first(o.name), way: o.way, slot: o.slot, style: o.style, qty: o.qty, packed: !!o.packed_at, gone: !!(o.out_at || o.done_at) })),
    } : null,
    money: money ? { ...books(t, money), day: past ? shortDay(past.date) : shortDay(night!.date), final: !!past, menuId: money.id } : null,
  };
}

function labels(t: Town, c: Row) {
  if (!c.reg_number) throw new Oops('Labels print once the Colorado number is in.', 403);
  const m = menuOf(t, c), n = m ? t.one('SELECT * FROM nights WHERE id=?', m.night_id)! : t.night()!;
  const boxes = (style: string) => m && n.closed ? t.one("SELECT coalesce(sum(qty),0) n FROM lines WHERE menu_id=? AND status='paid' AND style=?", m.id, style)!.n as number : 0;
  const food = m ?? c, one = (style: string) => ({
    style, count: boxes(style), dish: style === 'vegan' ? 'Vegan ' + food.dish : food.dish, made: t.real && !m ? '' : n.date, ing: style === 'vegan' ? food.vegan_ing : food.ing,
    full: c.full, county: COUNTY, phone: c.phone, number: c.reg_number,
  });
  return { cook: c.cook, ready: !!n.closed, day: longDay(n.date), labels: ['classic', ...(food.vegan_ing ? ['vegan'] : [])].map(one) };
}

const rideOf = (t: Town) => t.night()!;
const onBike = (ls: Row[]) => ls.filter(l => l.out_at && !l.done_at);
function ride(t: Town, me: Row) {
  const n = rideOf(t), mine = n.rider_id === me.id;
  const boxes = (ls: Row[]) => ls.map(l => `${l.qty} × ${l.style === 'vegan' ? 'vegan ' : ''}${shortName({ id: l.cook_id, dish: l.dish }).toLowerCase()}`).join(', ');
  const base = { night: nightView(n), mine, taken: !!n.rider_id && !mine, tonight: dateOf(t.now()) === n.date };
  if (!mine || !n.closed) return { ...base, cooks: [], drops: [] };
  const lines = t.all("SELECT l.*, m.cook_id, c.cook, m.dish, c.address kitchen, o.slot, o.address, o.way, u.name FROM lines l JOIN menus m ON m.id=l.menu_id JOIN cooks c ON c.id=m.cook_id JOIN orders o ON o.id=l.order_id JOIN users u ON u.id=o.user_id WHERE m.night_id=? AND l.status='paid' ORDER BY o.slot, o.id, l.id", n.id);
  const bike = lines.filter(l => l.way === 'bike'), group = (rows: Row[], k: string) => [...Map.groupBy(rows, l => l[k]).values()];
  return {
    ...base,
    cooks: group(lines, 'cook_id').map(ls => {
      const by = ls.filter(l => l.way === 'bike');
      return { id: ls[0].cook_id, cook: ls[0].cook, address: ls[0].kitchen, boxes: ls.reduce((a, l) => a + l.qty, 0), bags: new Set(by.map(l => l.order_id)).size, packed: by.every(l => l.packed_at), got: by.length > 0 && by.every(l => l.out_at) };
    }),
    drops: group(bike, 'order_id').map(ls => {
      const done = ls.every(l => l.done_at), out = ls.every(l => l.out_at), by = Math.min(...ls.filter(l => l.out_at).map(l => l.out_at)) + NIGHT.tripHours * 3_600_000;
      return {
        // The address goes away once dinner's handed over.
        id: ls[0].order_id, name: first(ls[0].name), address: done ? '' : ls[0].address, slot: ls[0].slot, done, out, wait: [...new Set(ls.filter(l => !l.out_at).map(l => l.cook))],
        by: Number.isFinite(by) ? by : null, what: boxes(ls), aboard: boxes(onBike(ls)), lines: onBike(ls).map(l => l.id).join(),
      };
    }).sort((a, b) => Number(a.done) - Number(b.done) || Number(b.out) - Number(a.out)),
  };
}

// ---- Requests ----

type Ask = { t: Town; me: Row; body: Row; path: string[]; url: URL };
const cookOf = (a: Ask) => a.t.one('SELECT * FROM cooks WHERE user_id=?', a.me.id) ?? (() => { throw new Oops('You don’t have a kitchen here yet.', 403); })();
const liveMenu = (a: Ask) => { const c = cookOf(a), m = menuOf(a.t, c); if (!m) throw new Oops('You’re not on the menu yet.'); return { c, m, n: a.t.one('SELECT * FROM nights WHERE id=?', m.night_id)! }; };
/** The last dinner this cook's papers have to cover. */
const paperDate = (t: Town, c: Row): string => t.one("SELECT max(n.date) d FROM menus m JOIN nights n ON n.id=m.night_id WHERE m.cook_id=? AND m.status!='off' AND n.done=0", c.id)!.d ?? t.nextOpen();
const cooking = (a: Ask) => {
  const k = liveMenu(a);
  if (k.m.status !== 'on' || !k.n.closed || dateOf(a.t.now()) !== k.n.date) throw new Oops('That opens on the day you cook.');
  return k;
};
const riding = (a: Ask) => {
  const n = rideOf(a.t);
  if (!a.me.rider || n.rider_id !== a.me.id) throw new Oops('This isn’t your ride.', 403);
  if (dateOf(a.t.now()) !== n.date) throw new Oops('That opens on the night.');
  return n;
};
const dropLines = (t: Town, nightId: number, orderId: unknown) => {
  const ls = t.all("SELECT l.* FROM lines l JOIN orders o ON o.id=l.order_id WHERE o.id=? AND o.night_id=? AND o.way='bike' AND l.status='paid' ORDER BY l.id", whole(orderId, 1, 1e12), nightId);
  if (!ls.length) throw new Oops('We can’t find that one.', 404);
  return ls;
};
async function setCard(t: Town, me: Row, token: unknown) {
  if (typeof token !== 'string' || !(token in PRETEND_CARDS) || (t.pay.kind !== 'pretend' && !token.startsWith('pm_card_'))) throw new Oops('Pick one of the pretend cards.', 400);
  let saved;
  try { saved = await t.pay.saveCard(String(me.id), token, me.customer); }
  catch { throw new Oops('That card didn’t save. Try another.', 402); }
  t.all('UPDATE users SET customer=?, card=?, card_name=? WHERE id=?', saved.customer, saved.card, PRETEND_CARDS[token].split(', ')[1], me.id);
}

export function newCook(t: Town, me: Row, dish: string, min: number) {
  const base = first(me.name).toLowerCase().replace(/[^a-z]/g, '') || 'cook';
  let id = base, i = 2; while (t.one('SELECT 1 FROM cooks WHERE id=?', id) || DISHES.some(d => d.id === id)) id = `${base}-${i++}`;
  t.all('INSERT INTO cooks(id, user_id, cook, full, phone, address, dish, min, cap, sample) VALUES(?,?,?,?,?,?,?,?,?,?)', id, me.id, first(me.name), me.name, me.phone, me.address, dish, min, Math.round(min * 1.5), t.real ? 0 : 1);
}

const GET: Record<string, (a: Ask) => unknown> = {
  track: a => track(a.t, a.me),
  kitchen: async a => {
    const c = cookOf(a);
    // Back from the bank's own page: see if it's done.
    if (c.account && !c.bank_ready && await a.t.pay.accountReady(c.account)) a.t.all('UPDATE cooks SET bank_ready=1 WHERE id=?', c.id);
    return kitchen(a.t, cookOf(a));
  },
  ride: a => { if (!a.me.rider) throw new Oops('This page is for riders.', 403); return ride(a.t, a.me); },
  labels: a => {
    const c = a.t.one('SELECT * FROM cooks WHERE id=?', a.path[1] ?? '');
    const n = rideOf(a.t);
    if (!c || !(c.user_id === a.me.id || (a.me.rider && n.rider_id === a.me.id && n.closed && a.t.one("SELECT 1 FROM menus WHERE night_id=? AND cook_id=? AND status='on'", n.id, c.id)))) throw new Oops('These labels aren’t yours.', 403);
    return labels(a.t, c);
  },
};

const POST: Record<string, (a: Ask) => unknown> = {
  'me': async ({ t, me, body }) => {
    if (body.address !== undefined) t.all('UPDATE users SET address=? WHERE id=?', text(body.address, 120, 'Where should the bike go?', 1, 'address'), me.id);
    if (body.card !== undefined) await setCard(t, me, body.card);
  },
  'order': async ({ t, me, body }) => {
    if (typeof body.key !== 'string' || !/^[\w-]{8,64}$/.test(body.key) || !Array.isArray(body.items) || !body.items.length || body.items.length > 40) throw new Oops('Your plate’s empty.', 400);
    if (!['bike', 'pickup'].includes(body.way) || !NIGHT.slots.includes(body.slot)) throw new Oops('Pick a way and a time.', 400);
    const items = body.items.map((i: Row) => ({ cook: text(i?.cook, 60), menu: whole(i.menu, 1, 1e12), style: i.style === 'vegan' ? 'vegan' : 'classic', qty: whole(i.qty, 1, MENU.capHigh) }));
    return t.order(me, { key: body.key, night: text(body.night, 10), items, way: body.way, slot: body.slot, address: text(body.address, 120, '', 0), card: text(body.card, 60, '', 0), total: whole(body.total, 1, 1e8) });
  },
  'swap': ({ t, me, body }) => t.swap(me, whole(body.line, 1, 1e12), text(body.cook, 60), whole(body.menu, 1, 1e12), body.style === 'vegan' ? 'vegan' : 'classic'),
  'money-back': ({ t, me, body }) => t.moneyBack(me, whole(body.line, 1, 1e12)),
  'money-back-moved': ({ t, me, body }) => t.moneyBackMoved(me, whole(body.order, 1, 1e12)),

  'kitchen/dish': a => {
    const { t, me, body } = a, had = t.one('SELECT * FROM cooks WHERE user_id=?', me.id);
    if (had && t.one("SELECT 1 FROM menus m JOIN nights n ON n.id=m.night_id WHERE m.cook_id=? AND n.done=0 AND m.status!='off'", had.id)) throw new Oops('Your dish is set until this dinner’s done.');
    const dish = text(body.dish, 40, 'What’s the dish called?');
    if (!had && t.real) throw new Oops('Take a place first.', 403);
    if (!had) {
      if (!me.address) throw new Oops('Add your kitchen’s address first.', 400);
      newCook(t, me, dish, whole(body.min ?? MENU.min, MENU.minLow, MENU.minHigh));
      return;
    }
    // The dollar limits here keep a year of dinners under the state's $150,000: 12 x 100 plates x $60 is $72,000.
    t.all('UPDATE cooks SET dish=?, price=?, get=?, ing=?, has=?, meat=?, meat_ok=CASE WHEN ? THEN meat_ok ELSE 0 END, vegan_ing=CASE dish WHEN ? THEN vegan_ing ELSE \'\' END, vegan_has=CASE dish WHEN ? THEN vegan_has ELSE \'\' END WHERE id=?', dish,
      whole(body.price, 1, MENU.priceHigh, `Pick a price from $1 to $${MENU.priceHigh}.`, 'price') * 100, text(body.get, 60, 'What does one plate get you?', 1, 'get'), text(body.ing, 600, 'List every ingredient.', 1, 'ing'),
      text(body.has, 120, 'Name any allergens, or say None.', 1, 'has'), body.meat ? 1 : 0, body.meat ? 1 : 0, dish, dish, had.id);
  },
  'kitchen/class': a => {
    const c = cookOf(a), day = text(a.body.day, 10);
    if (!/^\d{4}-\d\d-\d\d$/.test(day) || day > dateOf(a.t.now())) throw new Oops('When did you finish the class?', 400, { field: 'day' });
    if (a.body.covers !== true) throw new Oops('Hot food needs a class that covers time and temperature.', 400);
    a.t.all('UPDATE cooks SET class_on=? WHERE id=?', day, c.id);
  },
  'kitchen/applied': a => { a.t.all('UPDATE cooks SET applied=1 WHERE id=?', cookOf(a).id); },
  'kitchen/number': a => {
    const c = cookOf(a), number = text(a.body.number, 40, 'Type the number Colorado gave you.').toUpperCase(), day = text(a.body.day, 10);
    if (!c.class_on) throw new Oops('The class comes first. Colorado asks for its certificate.');
    if (a.t.real && /^SAMPLE/.test(number)) throw new Oops('Type the number Colorado gave you.', 400, { field: 'number' });
    const contact = a.t.real ? text(a.body.contact, 60, 'Colorado wants a phone or an email on your label.', 5, 'contact') : c.phone;
    if (!a.t.real && SAMPLES_ONLY && !/^SAMPLE-[A-Z0-9-]{1,30}$/.test(number)) throw new Oops('This is a practice run. Use a made-up number, like SAMPLE-0123.', 400, { field: 'number' });
    if (!/^\d{4}-\d\d-\d\d$/.test(day) || day > dateOf(a.t.now())) throw new Oops('When did you register?', 400, { field: 'day' });
    if (regEnds(day) <= paperDate(a.t, c)) throw new Oops('That one runs out before dinner. Renew it with Colorado first.', 400, { field: 'day' });
    a.t.all('UPDATE cooks SET reg_number=?, reg_on=?, phone=?, applied=1 WHERE id=?', number, day, contact, c.id);
  },
  'kitchen/meat': a => { a.t.all('UPDATE cooks SET meat_ok=1 WHERE id=? AND meat=1', cookOf(a).id); },
  'kitchen/bank': async a => {
    const c = cookOf(a);
    if (c.bank_ready) return {};
    const r = await a.t.pay.openAccount(c.id, c.full, a.url.origin + '/kitchen/papers', c.account);
    a.t.all('UPDATE cooks SET account=?, bank_ready=? WHERE id=?', r.account, r.url ? 0 : 1, c.id);
    return { url: r.url };
  },
  'kitchen/open': a => { a.t.openMenu(cookOf(a)); },
  'kitchen/numbers': a => { const c = cookOf(a), m = menuOf(a.t, c); a.t.setNumbers(c, m, whole(a.body.min, 1, 1e4), whole(a.body.cap, 1, 1e4)); },
  'kitchen/choose': a => { if (typeof a.body.cook !== 'boolean') throw new Oops('Pick one.', 400); a.t.choose(liveMenu(a).m, a.body.cook); },
  'kitchen/drop': a => { a.t.dropOut(liveMenu(a).m); },
  'kitchen/spent': a => {
    const c = cookOf(a), k = kitchen(a.t, c).money;
    if (!k) throw new Oops('Nothing sold yet.');
    a.t.all('UPDATE menus SET spent=? WHERE id=? AND cook_id=?', whole(Math.round(Number(a.body.dollars) * 100), 0, 1e7, 'How much did groceries cost?', 'dollars'), k.menuId, c.id);
  },
  'kitchen/pack': a => {
    const { m } = cooking(a), line = whole(a.body.line, 1, 1e12);
    a.t.all("UPDATE lines SET packed_at=? WHERE menu_id=? AND id=? AND status='paid' AND out_at IS NULL AND done_at IS NULL", a.body.packed === false ? null : a.t.now(), m.id, line);
  },
  'kitchen/handed': a => {
    const { m } = cooking(a);
    a.t.all("UPDATE lines SET done_at=? WHERE menu_id=? AND id=? AND status='paid' AND packed_at IS NOT NULL AND order_id IN (SELECT id FROM orders WHERE way='pickup')", a.body.undo ? null : a.t.now(), m.id, whole(a.body.line, 1, 1e12));
  },

  'ride/take': a => {
    if (!a.me.rider) throw new Oops('This page is for riders.', 403);
    a.t.all('UPDATE nights SET rider_id=? WHERE id=? AND rider_id IS NULL', a.me.id, rideOf(a.t).id);
    if (rideOf(a.t).rider_id !== a.me.id) throw new Oops('Someone else has this ride.');
  },
  'ride/got': a => {
    const n = riding(a), ls = a.t.all("SELECT l.* FROM lines l JOIN menus m ON m.id=l.menu_id JOIN orders o ON o.id=l.order_id WHERE m.night_id=? AND m.cook_id=? AND o.way='bike' AND l.status='paid'", n.id, text(a.body.cook, 60));
    if (!ls.length || !ls.every(l => l.packed_at)) throw new Oops('Those bags aren’t packed yet.');
    ls.forEach(l => a.t.all('UPDATE lines SET out_at=? WHERE id=? AND out_at IS NULL', a.t.now(), l.id));
  },
  'ride/done': a => {
    const ls = dropLines(a.t, riding(a).id, a.body.order);
    if (!ls.every(l => l.out_at)) throw new Oops('Pick up every dish first.');
    if (a.body.undo) return void ls.forEach(l => a.t.all('UPDATE lines SET done_at=NULL WHERE id=?', l.id));
    ls.forEach(l => a.t.all('UPDATE lines SET done_at=? WHERE id=? AND done_at IS NULL', a.t.now(), l.id));
  },
  'ride/missed': a => {
    const ls = onBike(dropLines(a.t, riding(a).id, a.body.order));
    if (!ls.length) throw new Oops('That one isn’t on your bike.');
    // Only what the rider agreed to: another dish may have been picked up since.
    if (a.body.lines !== ls.map(l => l.id).join()) throw new Oops('What’s on your bike changed. Look again, and nobody got money back yet.');
    a.t.tx(() => ls.forEach(l => a.t.refundLine(l.id, 'not delivered')));
  },
};

async function signUp(t: Town, body: Row, from: string) {
  const name = text(body.name, 30, 'What’s your name?', 1, 'name'), phone = phoneOf(body.phone), address = text(body.address, 120, 'Where do you live?', 1, 'address');
  if (typeof body.password !== 'string' || body.password.length < 8 || body.password.length > 200) throw new Oops('Make your password eight letters or more.', 400, { field: 'password' });
  guard(t, phone, from);
  if (t.one('SELECT 1 FROM users WHERE phone=?', phone)) throw new Oops('That number already has an account. Sign in instead.');
  const salt = newSalt(), pass = await hashPass(body.password, salt);
  try { return t.one('INSERT INTO users(name, phone, salt, pass, address) VALUES(?,?,?,?,?) RETURNING *', name, phone, salt, pass, address)!; }
  catch { throw new Oops('That number already has an account. Sign in instead.'); }
}
async function checkPassword(t: Town, body: Row, from: string) {
  const phone = phoneOf(body.phone), pass = typeof body.password === 'string' ? body.password.slice(0, 200) : '';
  guard(t, phone, from);
  const u = t.one('SELECT * FROM users WHERE phone=?', phone), hash = await hashPass(pass, u?.salt ?? 'nobody');
  if (!u?.pass || hash !== u.pass) throw new Oops('That phone and password don’t match.', 401);
  t.all('DELETE FROM tries WHERE k=?', 'phone ' + phone);
  return u;
}

export async function handle(t: Town, req: Request): Promise<Response> {
  const url = new URL(req.url), path = url.pathname.slice(5).split('/'), name = path.join('/');
  const headers = new Headers({ 'cache-control': 'no-store' });
  try {
    let body: Row = {};
    if (req.method === 'POST') {
      const raw = await req.text();
      if (raw.length > 16_384) throw new Oops('That’s too much.', 413);
      try { body = JSON.parse(raw); } catch { throw new Oops('We couldn’t read that.', 400); }
      if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Oops('We couldn’t read that.', 400);
    }
    if (t.privateCopy && t.testDesk) await t.fill();
    await t.tick();
    const secure = url.protocol === 'https:';
    if (path[0] === 'desk' && !t.privateCopy && !['localhost', '127.0.0.1'].includes(url.hostname)) throw new Oops('Nothing here.', 404);
    if (path[0] === 'desk') return Response.json(await desk(t, req.method, path[1] ?? '', body, headers, secure), { headers });
    // Before anything else is looked at: the real town only does what's on its list.
    if (t.real && !REAL[req.method]?.includes(path[0] === 'labels' && path.length === 2 ? 'labels' : name)) throw new Oops('That isn’t open yet.', 403);
    let me = t.real ? await whoIsReal(t, req) : await whoIs(t, req), out: unknown;
    if (req.method === 'GET') {
      if (name === 'town') out = {};
      else {
        const f = GET[path[0]];
        if (!f) throw new Oops('Nothing here.', 404);
        if (!me) throw new Oops('Sign in first.', 401);
        out = await f({ t, me, body, path, url });
      }
    } else if (req.method === 'POST') {
      // The screen says who it was drawn for. If someone else signed in since, on another tab, nothing happens in their name.
      const who = req.headers.get('x-who');
      if (me && who !== null && who !== String(t.real ? me.account : me.id) && !['code', 'sign-in', 'sign-out'].includes(name)) throw new Oops(`You’re signed in as ${first(me.name) || me.email} now. Take another look.`);
      const from = req.headers.get('cf-connecting-ip') ?? '';
      if (t.real && name === 'code') out = await sendCode(t, body, from, url);
      else if (t.real && name === 'place') {
        if (!me) throw new Oops('Sign in first.', 401);
        out = { full: !takePlace(t, me, body) };
        me = t.one('SELECT * FROM users WHERE id=?', me.id);
      } else if (t.real && name === 'sign-in') {
        const r = await enter(t, body, from);
        me = t.one('SELECT * FROM users WHERE id=?', r.me); out = { full: r.full };
        headers.set('set-cookie', cookie(r.token, 90 * 86_400_000, secure));
      } else if (t.real && (name === 'leave' || name === 'sign-out')) {
        await goodbye(t, req, me, name === 'leave');
        headers.set('set-cookie', cookie('', 0, secure)); me = undefined;
      } else if (name === 'sign-up' || name === 'sign-in') {
        me = name === 'sign-up' ? await signUp(t, body, from) : await checkPassword(t, body, from);
        headers.set('set-cookie', await signIn(t, me.id, secure));
      } else if (name === 'sign-out') {
        const token = tokenOf(req);
        if (token) t.all('DELETE FROM sessions WHERE token=?', await sha(token));
        headers.set('set-cookie', `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
        me = undefined;
      } else {
        const f = POST[name];
        if (!f) throw new Oops('Nothing here.', 404);
        if (!me) throw new Oops('Sign in first.', 401);
        out = await f({ t, me, body, path, url });
        await t.tick();
        me = t.one('SELECT * FROM users WHERE id=?', me.id);
      }
    } else throw new Oops('Nothing here.', 405);
    return Response.json({ ...(out as object ?? {}), town: t.real ? realTown(t, me) : town(t, me) }, { headers });
  } catch (e) {
    if (e instanceof Oops) return Response.json({ error: e.message, ...e.more }, { status: e.status, headers });
    console.error(e);
    return Response.json({ error: 'Something went wrong on our side. Try again.' }, { status: 500, headers });
  }
}
