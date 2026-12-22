// Who may see and do what. Every read and write is limited to the person signed in.
import { DISHES, LINKS, MENU, NIGHT, SAMPLES_ONLY } from '../public/settings.js';
import { desk } from './desk.ts';
import { PRETEND_CARDS } from './pretend.ts';
import { checkAt, closeAt, dateOf, longDay, monthName, nightAfter, shortDay } from './time.ts';
import { Oops, planOf, type Row, type Town } from './town.ts';

const enc = new TextEncoder();
const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b as ArrayBuffer)].map(x => x.toString(16).padStart(2, '0')).join('');
const random = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const sha = async (s: string) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
export const hashPass = async (pass: string, salt: string) =>
  hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: 100_000 }, await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveBits']), 256));
export const newSalt = random;

const text = (v: unknown, max: number, what = '', min = 1) => {
  const s = typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '';
  if (s.length < min || s.length > max) throw new Oops(what || 'Something’s missing.', 400);
  return s;
};
const whole = (v: unknown, low: number, high: number, what = 'That number doesn’t work.') => {
  if (!Number.isInteger(v) || (v as number) < low || (v as number) > high) throw new Oops(what, 400);
  return v as number;
};
const phoneOf = (v: unknown) => {
  const d = String(v ?? '').replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
  if (d.length !== 10) throw new Oops('That phone number needs ten digits.', 400);
  if (SAMPLES_ONLY && !/^\d{3}55501\d\d$/.test(d)) throw new Oops('This is a practice run. Use a made-up 555-01 number, like 970-555-0123.', 400);
  return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
};
const first = (name: string) => name.split(' ')[0];

// ---- Sessions ----

const COOKIE = 'grubonia';
const WEEK = 7 * 86_400_000;
export async function signIn(t: Town, userId: number, secure: boolean) {
  const token = random();
  t.all('INSERT INTO sessions VALUES(?,?,?)', await sha(token), userId, Date.now() + WEEK);
  return `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${WEEK / 1000}${secure ? '; Secure' : ''}`;
}
const tokenOf = (req: Request) => req.headers.get('cookie')?.match(new RegExp(`(?:^|; )${COOKIE}=([0-9a-f]{64})`))?.[1];
const whoIs = async (t: Town, req: Request) => {
  const token = tokenOf(req);
  return token ? t.one('SELECT u.* FROM users u JOIN sessions s ON s.user_id=u.id WHERE s.token=? AND s.expires>?', await sha(token), Date.now()) : undefined;
};
const misses = new Map<string, { n: number; until: number }>();
function guard(phone: string) {
  const m = misses.get(phone);
  if (m && m.until > Date.now() && m.n >= 8) throw new Oops('Too many tries. Wait ten minutes.', 429);
  misses.set(phone, { n: (m && m.until > Date.now() ? m.n : 0) + 1, until: Date.now() + 600_000 });
}

// ---- What each person sees ----

const art = (id: string) => {
  const d = DISHES.find(d => d.id === id);
  return { sticker: d?.sticker ?? null, face: d?.face ?? null, color: d?.color ?? null, ink: d?.ink ?? null, tilt: d?.tilt ?? 0, say: d?.say ?? '', inPost: d?.inPost };
};
const shortName = (c: Row) => DISHES.find(d => d.id === c.id)?.short ?? c.dish;
export const nightView = (n: Row) => ({
  date: n.date, day: longDay(n.date), checked: !!n.checked, closed: !!n.closed, month: monthName(n.date),
  next: shortDay(nightAfter(n.date)), nextMonth: monthName(nightAfter(n.date)),
  checkDay: longDay(dateOf(checkAt(n.date))), closeDay: longDay(dateOf(closeAt(n.date))),
  moved: n.moved_from ? { from: shortDay(n.moved_from), to: shortDay(n.date) } : null,
});
const dishView = (t: Town, r: Row) => ({
  id: r.id, cook: r.cook, full: r.full, dish: r.dish, short: shortName(r), price: r.menu_price, get: r.get, ing: r.ing, has: r.has, veganIng: r.vegan_ing, veganHas: r.vegan_has,
  min: r.menu_min, cap: r.menu_cap, sold: t.sold(r.menu_id), left: Math.max(0, r.menu_cap - t.taken(r.menu_id)), status: r.status, ...art(r.id),
});
const MENUS = 'SELECT c.*, m.id menu_id, m.price menu_price, m.min menu_min, m.cap menu_cap, m.status, m.steps FROM menus m JOIN cooks c ON c.id=m.cook_id WHERE m.night_id=?';
const dishes = (t: Town, nightId: number) => {
  const order = (id: string) => { const i = DISHES.findIndex(d => d.id === id); return i < 0 ? 99 : i; };
  return t.all(MENUS, nightId).map(r => dishView(t, r)).sort((a, b) => order(a.id) - order(b.id));
};

function town(t: Town, me?: Row) {
  const n = t.night()!;
  const cook = me && t.one('SELECT id, cook FROM cooks WHERE user_id=?', me.id);
  return {
    now: t.now(), night: nightView(n), dishes: dishes(t, n.id), pay: t.pay.kind, cards: PRETEND_CARDS,
    me: me ? {
      name: first(me.name), address: me.address, card: me.card_name, rider: !!me.rider, cook: cook ?? null,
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
    const rows = t.all("SELECT l.*, m.steps, m.status menu_status, c.id cook_id, c.cook, c.dish, c.address FROM lines l JOIN menus m ON m.id=l.menu_id JOIN cooks c ON c.id=m.cook_id WHERE l.order_id=? AND l.status!='failed' AND l.status!='held' ORDER BY l.id", o.id);
    const refunds = t.all('SELECT r.amount, r.status, r.why, l.id line FROM refunds r JOIN lines l ON l.id=r.line_id WHERE l.order_id=?', o.id);
    return {
      id: o.id, way: o.way, slot: o.slot, address: o.address, canTakeBack: !n.closed && o.id <= (n.moved_order ?? 0),
      lines: rows.filter(l => ['paid', 'asking', 'answering'].includes(l.status)).map(l => ({
        id: l.id, cookId: l.cook_id, cook: l.cook, short: shortName({ id: l.cook_id, dish: l.dish }), style: l.style, qty: l.qty, price: l.price, asking: l.status !== 'paid', menu: l.menu_status, ...art(l.cook_id),
        stage: l.done_at ? 6 : l.out_at ? 5 : l.packed_at ? (o.way === 'pickup' ? 5 : 4) : l.steps ? 3 : n.closed ? 2 : n.checked ? 1 : 0,
        // A pickup address is shown once orders close, and only to the person picking up.
        ...(o.way === 'pickup' && n.closed && l.status === 'paid' ? { porch: l.address } : {}),
      })),
      swaps: rows.filter(l => l.from_line && l.status !== 'answering').map(l => {
        const old = rows.find(x => x.id === l.from_line)!;
        return { short: shortName({ id: l.cook_id, dish: l.dish }), cook: l.cook, more: l.qty * l.price - old.qty * old.price };
      }),
      back: refunds.filter(r => r.why !== 'swapped').map(r => {
        const l = rows.find(x => x.id === r.line)!;
        return { amount: r.amount, cook: l.cook, short: shortName({ id: l.cook_id, dish: l.dish }), why: r.why, done: r.status === 'done' };
      }),
    };
  });
  return { night: nightView(n), current: !n.done, orders, options: n.closed ? [] : dishes(t, n.id).filter(d => d.status === 'on' && d.left > 0) };
}

/** The menu a cook's screens are about: tonight's if they're on it, else the latest one. */
const menuOf = (t: Town, c: Row) => {
  const n = t.night()!;
  return t.one('SELECT * FROM menus WHERE cook_id=? AND night_id=?', c.id, n.id) ?? t.one('SELECT m.* FROM menus m JOIN nights n ON n.id=m.night_id WHERE m.cook_id=? ORDER BY n.date DESC LIMIT 1', c.id);
};
function books(t: Town, m: Row) {
  const p = t.one('SELECT coalesce(sum(amount*taken),0) got, coalesce(sum(fee*taken),0) fees, coalesce(sum(CASE WHEN status=\'void\' THEN amount*taken ELSE 0 END),0) undone FROM payments WHERE menu_id=?', m.id)!;
  const back = p.undone + t.one('SELECT coalesce(sum(r.amount),0) n FROM refunds r JOIN lines l ON l.id=r.line_id WHERE l.menu_id=?', m.id)!.n;
  return { got: p.got, back, fees: p.fees, spent: m.spent, plates: t.sold(m.id), kept: p.got - back - p.fees - (m.spent ?? 0) };
}
function kitchen(t: Town, c: Row) {
  const n = t.night()!, m = menuOf(t, c), night = m && t.one('SELECT * FROM nights WHERE id=?', m.night_id)!;
  const d = DISHES.find(d => d.id === c.id), plan = planOf(c.id), sold = m ? t.sold(m.id) : 0;
  const { user_id, account, customer, ...own } = c as Row;
  const past = t.one("SELECT m.*, n.date FROM menus m JOIN nights n ON n.id=m.night_id WHERE m.cook_id=? AND n.closed=1 AND m.status='on' ORDER BY n.date DESC LIMIT 1", c.id);
  const money = past ?? m;
  const canOpen = !m || (m.status === 'off' && night!.id === n.id && !n.checked) || (!!n.checked && !t.one('SELECT 1 FROM menus m JOIN nights n ON n.id=m.night_id WHERE m.cook_id=? AND n.date>?', c.id, n.date)) || !!night!.done;
  return {
    cook: { ...own, short: shortName(c), ...art(c.id) }, missing: t.missing(c), links: LINKS, today: dateOf(t.now()), bankIsPretend: t.pay.kind === 'pretend',
    canOpen, opensFor: shortDay(n.checked ? nightAfter(n.date) : n.date),
    night: night ? nightView(night) : nightView(n),
    menu: m ? {
      status: m.status, min: m.min, cap: m.cap, price: m.price, sold, taken: t.taken(m.id), steps: m.steps, tonight: dateOf(t.now()) === night!.date, over: !!night!.done,
      orders: t.all("SELECT o.id, u.name, o.way, o.slot, l.style, l.qty, l.packed_at, l.out_at, l.done_at FROM lines l JOIN orders o ON o.id=l.order_id JOIN users u ON u.id=o.user_id WHERE l.menu_id=? AND l.status='paid' ORDER BY o.slot, u.name, o.id", m.id)
        .map(o => ({ id: o.id, name: first(o.name), way: o.way, slot: o.slot, style: o.style, qty: o.qty, packed: !!o.packed_at, gone: !!(o.out_at || o.done_at) })),
      plan: plan.map(([time, what, note, temp], i) => ({ time, what, note: note.replace(/\{(\d)\}/, (_: string, k: string) => String(sold * +k)), temp: temp === 'temp' || i === plan.length - 2 })),
      temps: t.all('SELECT step, f, at FROM temps WHERE menu_id=? ORDER BY id', m.id),
      list: (d?.recipe ?? c.ing.split(/,\s*(?![^(]*\))/).map((x: string) => [x, 0, ''])).map(([item, each, unit]: any, i: number) => {
        const amount = Math.ceil(each * sold * 2) / 2;
        return { item, amount: each && sold ? `${amount} ${amount === 1 ? unit.replace(/(?<=ch)es$|s$/, '') : unit}`.trim() : '', got: !!t.one('SELECT 1 FROM shopped WHERE menu_id=? AND item=?', m.id, i) };
      }),
    } : null,
    money: money ? { ...books(t, money), day: past ? shortDay(past.date) : night!.day, final: !!past, menuId: money.id } : null,
  };
}

function labels(t: Town, c: Row) {
  if (!c.reg_number) throw new Oops('Labels print once the Colorado number is in.', 403);
  const m = menuOf(t, c), n = m ? t.one('SELECT * FROM nights WHERE id=?', m.night_id)! : t.night()!;
  const boxes = (style: string) => m && n.closed ? t.one("SELECT coalesce(sum(qty),0) n FROM lines WHERE menu_id=? AND status='paid' AND style=?", m.id, style)!.n as number : 0;
  const one = (style: string) => ({
    style, count: boxes(style), dish: style === 'vegan' ? 'Vegan ' + c.dish : c.dish, made: n.date, ing: style === 'vegan' ? c.vegan_ing : c.ing,
    full: c.full, county: c.county, phone: c.phone, number: c.reg_number,
  });
  return { cook: c.cook, ready: !!n.closed, day: longDay(n.date), labels: ['classic', ...(c.vegan_ing ? ['vegan'] : [])].map(one) };
}

const rideOf = (t: Town) => t.night()!;
function ride(t: Town, me: Row) {
  const n = rideOf(t), mine = n.rider_id === me.id;
  const base = { night: nightView(n), mine, taken: !!n.rider_id && !mine, tonight: dateOf(t.now()) === n.date };
  if (!mine || !n.closed) return { ...base, cooks: [], drops: [] };
  const lines = t.all("SELECT l.*, m.cook_id, c.cook, c.dish, c.address kitchen, o.slot, o.address, o.way, u.name FROM lines l JOIN menus m ON m.id=l.menu_id JOIN cooks c ON c.id=m.cook_id JOIN orders o ON o.id=l.order_id JOIN users u ON u.id=o.user_id WHERE m.night_id=? AND l.status='paid' ORDER BY o.slot, o.id", n.id);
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
        id: ls[0].order_id, name: first(ls[0].name), address: done ? '' : ls[0].address, slot: ls[0].slot, done, out,
        by: out ? by : null, late: out && !done && t.now() > by, what: ls.map(l => `${l.qty} × ${l.style === 'vegan' ? 'vegan ' : ''}${shortName({ id: l.cook_id, dish: l.dish }).toLowerCase()}`).join(', '),
      };
    }),
  };
}

// ---- Requests ----

type Ask = { t: Town; me: Row; body: Row; path: string[]; url: URL };
const cookOf = (a: Ask) => a.t.one('SELECT * FROM cooks WHERE user_id=?', a.me.id) ?? (() => { throw new Oops('You don’t have a kitchen here yet.', 403); })();
const liveMenu = (a: Ask) => { const c = cookOf(a), m = menuOf(a.t, c); if (!m) throw new Oops('You’re not on the menu yet.'); return { c, m, n: a.t.one('SELECT * FROM nights WHERE id=?', m.night_id)! }; };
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
  const ls = t.all("SELECT l.* FROM lines l JOIN orders o ON o.id=l.order_id WHERE o.id=? AND o.night_id=? AND o.way='bike' AND l.status='paid'", whole(orderId, 1, 1e12), nightId);
  if (!ls.length) throw new Oops('We can’t find that one.', 404);
  if (!ls.every(l => l.out_at)) throw new Oops('Pick up every dish first.');
  return { ls, late: t.now() > Math.min(...ls.map(l => l.out_at)) + NIGHT.tripHours * 3_600_000 };
};
async function setCard(t: Town, me: Row, token: unknown) {
  if (typeof token !== 'string' || !(token in PRETEND_CARDS) || (t.pay.kind !== 'pretend' && !token.startsWith('pm_card_'))) throw new Oops('Pick one of the pretend cards.', 400);
  let saved;
  try { saved = await t.pay.saveCard(String(me.id), token, me.customer); }
  catch { throw new Oops('That card didn’t save. Try another.', 402); }
  t.all('UPDATE users SET customer=?, card=?, card_name=? WHERE id=?', saved.customer, saved.card, PRETEND_CARDS[token].split(', ')[1], me.id);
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
    if (body.address !== undefined) t.all('UPDATE users SET address=? WHERE id=?', text(body.address, 120, 'Where should the bike go?'), me.id);
    if (body.card !== undefined) await setCard(t, me, body.card);
  },
  'order': async ({ t, me, body }) => {
    if (typeof body.key !== 'string' || !/^[\w-]{8,64}$/.test(body.key) || !Array.isArray(body.items) || !body.items.length || body.items.length > 40) throw new Oops('Your plate’s empty.', 400);
    if (!['bike', 'pickup'].includes(body.way) || !NIGHT.slots.includes(body.slot)) throw new Oops('Pick a way and a time.', 400);
    const items = body.items.map((i: Row) => ({ cook: text(i?.cook, 60), style: i.style === 'vegan' ? 'vegan' : 'classic', qty: whole(i.qty, 1, MENU.capHigh) }));
    return t.order(me, { key: body.key, items, way: body.way, slot: body.slot, total: whole(body.total, 1, 1e8) });
  },
  'swap': ({ t, me, body }) => t.swap(me, whole(body.line, 1, 1e12), text(body.cook, 60), body.style === 'vegan' ? 'vegan' : 'classic'),
  'money-back': ({ t, me, body }) => t.moneyBack(me, whole(body.line, 1, 1e12)),
  'money-back-moved': ({ t, me, body }) => t.moneyBackMoved(me, whole(body.order, 1, 1e12)),

  'kitchen/dish': a => {
    const { t, me, body } = a, had = t.one('SELECT * FROM cooks WHERE user_id=?', me.id);
    if (had && t.one("SELECT 1 FROM menus m JOIN nights n ON n.id=m.night_id WHERE m.cook_id=? AND n.done=0 AND m.status!='off'", had.id)) throw new Oops('Your dish is set until this dinner’s done.');
    const dish = text(body.dish, 40, 'What’s the dish called?');
    if (!had) {
      if (!me.address) throw new Oops('Add your kitchen’s address first.', 400);
      const base = first(me.name).toLowerCase().replace(/[^a-z]/g, '') || 'cook';
      let id = base, i = 2; while (t.one('SELECT 1 FROM cooks WHERE id=?', id) || DISHES.some(d => d.id === id)) id = `${base}-${i++}`;
      const min = whole(body.min ?? MENU.min, MENU.minLow, MENU.minHigh);
      t.all('INSERT INTO cooks(id, user_id, cook, full, phone, address, dish, min, cap) VALUES(?,?,?,?,?,?,?,?,?)', id, me.id, first(me.name), me.name, me.phone, me.address, dish, min, Math.round(min * 1.5));
      return;
    }
    // The dollar limits here keep a year of dinners under the state's $150,000: 12 x 100 plates x $60 is $72,000.
    t.all('UPDATE cooks SET dish=?, price=?, get=?, ing=?, has=?, county=?, meat=?, meat_ok=CASE WHEN ? THEN meat_ok ELSE 0 END WHERE id=?', dish,
      whole(body.price, 1, MENU.priceHigh, `Pick a price from $1 to $${MENU.priceHigh}.`) * 100, text(body.get, 60, 'What does one plate get you?'), text(body.ing, 600, 'List every ingredient.'),
      text(body.has, 120, '', 0), text(body.county, 40, 'Which county is your kitchen in?').replace(/ county$/i, ''), body.meat ? 1 : 0, body.meat ? 1 : 0, had.id);
  },
  'kitchen/class': a => {
    const c = cookOf(a), day = text(a.body.day, 10);
    if (!/^\d{4}-\d\d-\d\d$/.test(day) || day > dateOf(a.t.now())) throw new Oops('When did you finish the class?', 400);
    if (a.body.covers !== true) throw new Oops('Hot food needs a class that covers time and temperature.', 400);
    a.t.all('UPDATE cooks SET class_on=? WHERE id=?', day, c.id);
  },
  'kitchen/applied': a => { a.t.all('UPDATE cooks SET applied=1 WHERE id=?', cookOf(a).id); },
  'kitchen/number': a => {
    const c = cookOf(a), number = text(a.body.number, 40, 'Type the number Colorado gave you.').toUpperCase(), day = text(a.body.day, 10);
    if (!c.class_on) throw new Oops('The class comes first. Colorado asks for its certificate.');
    if (SAMPLES_ONLY && !/^SAMPLE-[A-Z0-9-]{1,30}$/.test(number)) throw new Oops('This is a practice run. Use a made-up number, like SAMPLE-0123.', 400);
    if (!/^\d{4}-\d\d-\d\d$/.test(day) || day > dateOf(a.t.now())) throw new Oops('When did you register?', 400);
    a.t.all('UPDATE cooks SET reg_number=?, reg_on=?, applied=1 WHERE id=?', number, day, c.id);
  },
  'kitchen/meat': a => { a.t.all('UPDATE cooks SET meat_ok=1 WHERE id=? AND meat=1', cookOf(a).id); },
  'kitchen/bank': async a => {
    const c = cookOf(a), r = await a.t.pay.openAccount(c.id, c.full, a.url.origin + '/kitchen/papers');
    a.t.all('UPDATE cooks SET account=?, bank_ready=? WHERE id=?', r.account, r.url ? 0 : 1, c.id);
    return { url: r.url };
  },
  'kitchen/open': a => { a.t.openMenu(cookOf(a)); },
  'kitchen/numbers': a => { const c = cookOf(a), m = menuOf(a.t, c); a.t.setNumbers(c, m, whole(a.body.min, 1, 1e4), whole(a.body.cap, 1, 1e4)); },
  'kitchen/choose': a => { if (typeof a.body.cook !== 'boolean') throw new Oops('Pick one.', 400); a.t.choose(liveMenu(a).m, a.body.cook); },
  'kitchen/drop': a => { a.t.dropOut(liveMenu(a).m); },
  'kitchen/shop': a => {
    const { m } = liveMenu(a), i = whole(a.body.item, 0, 99);
    a.t.all(a.body.got ? 'INSERT OR IGNORE INTO shopped VALUES(?,?)' : 'DELETE FROM shopped WHERE menu_id=? AND item=?', m.id, i);
  },
  'kitchen/spent': a => {
    const c = cookOf(a), k = kitchen(a.t, c).money;
    if (!k) throw new Oops('Nothing sold yet.');
    a.t.all('UPDATE menus SET spent=? WHERE id=? AND cook_id=?', whole(Math.round(Number(a.body.dollars) * 100), 0, 1e7, 'How much did groceries cost?'), k.menuId, c.id);
  },
  'kitchen/step': a => {
    const { c, m } = cooking(a), plan = planOf(c.id), i = whole(a.body.step, 0, plan.length - 2);
    if (i !== m.steps) return; // a second press of Done changes nothing
    const hold = i === plan.length - 2;
    if (hold || plan[i][3] === 'temp') {
      const f = Number(a.body.f);
      if (a.body.f === '' || !Number.isFinite(f) || f < 0 || f > 600) throw new Oops('What does the thermometer say?', 400);
      a.t.all('INSERT INTO temps(menu_id, step, f, at) VALUES(?,?,?,?)', m.id, i, f, a.t.now());
      if (hold && f < MENU.holdF) throw new Oops(`Keep it on the heat. It needs ${MENU.holdF}°F or hotter.`);
    }
    a.t.all('UPDATE menus SET steps=? WHERE id=? AND steps=?', i + 1, m.id, i);
  },
  'kitchen/pack': a => {
    const { c, m } = cooking(a), order = whole(a.body.order, 1, 1e12);
    if (m.steps < planOf(c.id).length - 1) throw new Oops('Check the heat first.');
    a.t.all("UPDATE lines SET packed_at=? WHERE menu_id=? AND order_id=? AND status='paid' AND out_at IS NULL AND done_at IS NULL", a.body.packed === false ? null : a.t.now(), m.id, order);
  },
  'kitchen/handed': a => {
    const { m } = cooking(a);
    a.t.all("UPDATE lines SET done_at=? WHERE menu_id=? AND order_id=? AND status='paid' AND packed_at IS NOT NULL AND done_at IS NULL AND order_id IN (SELECT id FROM orders WHERE way='pickup')", a.t.now(), m.id, whole(a.body.order, 1, 1e12));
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
    const { ls, late } = dropLines(a.t, riding(a).id, a.body.order);
    if (late && !ls.every(l => l.done_at)) throw new Oops('That’s past two hours, so it can’t be handed over.');
    ls.forEach(l => a.t.all('UPDATE lines SET done_at=? WHERE id=? AND done_at IS NULL', a.t.now(), l.id));
  },
  'ride/late': a => {
    const { ls, late } = dropLines(a.t, riding(a).id, a.body.order);
    if (!late || ls.some(l => l.done_at)) throw new Oops('There’s still time to deliver this one.');
    a.t.tx(() => ls.forEach(l => a.t.refundLine(l.id, 'too late')));
  },
};

async function signUp(t: Town, body: Row) {
  const name = text(body.name, 30, 'What’s your name?'), phone = phoneOf(body.phone), address = text(body.address, 120, 'Where do you live?');
  if (typeof body.password !== 'string' || body.password.length < 8 || body.password.length > 200) throw new Oops('Make your password eight letters or more.', 400);
  if (t.one('SELECT 1 FROM users WHERE phone=?', phone)) throw new Oops('That number already has an account. Sign in instead.');
  const salt = newSalt(), pass = await hashPass(body.password, salt);
  try { return t.one('INSERT INTO users(name, phone, salt, pass, address) VALUES(?,?,?,?,?) RETURNING *', name, phone, salt, pass, address)!; }
  catch { throw new Oops('That number already has an account. Sign in instead.'); }
}
async function checkPassword(t: Town, body: Row) {
  const phone = phoneOf(body.phone), pass = typeof body.password === 'string' ? body.password.slice(0, 200) : '';
  guard(phone);
  const u = t.one('SELECT * FROM users WHERE phone=?', phone), hash = await hashPass(pass, u?.salt ?? 'nobody');
  if (!u?.pass || hash !== u.pass) throw new Oops('That phone and password don’t match.', 401);
  misses.delete(phone);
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
    await t.tick();
    const secure = url.protocol === 'https:';
    if (path[0] === 'desk') return Response.json(await desk(t, req.method, path[1] ?? '', body, headers, secure), { headers });
    let me = await whoIs(t, req), out: unknown;
    if (req.method === 'GET') {
      if (name === 'town') out = {};
      else {
        const f = GET[path[0]];
        if (!f) throw new Oops('Nothing here.', 404);
        if (!me) throw new Oops('Sign in first.', 401);
        out = await f({ t, me, body, path, url });
      }
    } else if (req.method === 'POST') {
      if (name === 'sign-up' || name === 'sign-in') {
        me = name === 'sign-up' ? await signUp(t, body) : await checkPassword(t, body);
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
    return Response.json({ ...(out as object ?? {}), town: town(t, me) }, { headers });
  } catch (e) {
    if (e instanceof Oops) return Response.json({ error: e.message, ...e.more }, { status: e.status, headers });
    console.error(e);
    return Response.json({ error: 'Something went wrong on our side. Try again.' }, { status: 500, headers });
  }
}
