// The town's one database and every rule about plates, nights and money.
// Rule changes happen inside one synchronous transaction, so two people can't both take the last plate.
import { DurableObject } from 'cloudflare:workers';
import { ALL_SHORT, DISHES, MENU, NIGHT, PLAN } from '../public/settings.js';
import { PretendPayments, StripePayments, refuseLiveKeys, type Charge, type Payments } from './payments.ts';
import { addDays, checkAt, chooseBy, closeAt, dateOf, endAt, longDay, nightAfter } from './time.ts';
import { handle } from './api.ts';
import { seed } from './seed.ts';

export class Oops extends Error {
  status: number; more: object;
  constructor(message: string, status = 409, more: object = {}) { super(message); this.status = status; this.more = more; }
}
export type Row = Record<string, any>;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY, v TEXT);
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT NOT NULL, phone TEXT NOT NULL UNIQUE, salt TEXT, pass TEXT, address TEXT NOT NULL DEFAULT '',
  customer TEXT NOT NULL DEFAULT '', card TEXT NOT NULL DEFAULT '', card_name TEXT NOT NULL DEFAULT '', rider INTEGER NOT NULL DEFAULT 0, sample INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id INTEGER NOT NULL, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS tries(k TEXT PRIMARY KEY, n INTEGER NOT NULL, until INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS cooks(id TEXT PRIMARY KEY, user_id INTEGER NOT NULL UNIQUE, cook TEXT NOT NULL, full TEXT NOT NULL, phone TEXT NOT NULL, address TEXT NOT NULL, county TEXT NOT NULL DEFAULT '',
  dish TEXT NOT NULL, price INTEGER NOT NULL DEFAULT 0, get TEXT NOT NULL DEFAULT '', ing TEXT NOT NULL DEFAULT '', has TEXT NOT NULL DEFAULT '', vegan_ing TEXT NOT NULL DEFAULT '', vegan_has TEXT NOT NULL DEFAULT '',
  meat INTEGER NOT NULL DEFAULT 0, meat_ok INTEGER NOT NULL DEFAULT 0, min INTEGER NOT NULL, cap INTEGER NOT NULL, class_on TEXT NOT NULL DEFAULT '', applied INTEGER NOT NULL DEFAULT 0,
  reg_number TEXT NOT NULL DEFAULT '', reg_on TEXT NOT NULL DEFAULT '', account TEXT NOT NULL DEFAULT '', bank_ready INTEGER NOT NULL DEFAULT 0, sample INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS nights(id INTEGER PRIMARY KEY, date TEXT NOT NULL UNIQUE, checked INTEGER NOT NULL DEFAULT 0, closed INTEGER NOT NULL DEFAULT 0, done INTEGER NOT NULL DEFAULT 0,
  moved_from TEXT, moved_order INTEGER, rider_id INTEGER);
CREATE TABLE IF NOT EXISTS menus(id INTEGER PRIMARY KEY, night_id INTEGER NOT NULL, cook_id TEXT NOT NULL, dish TEXT NOT NULL, get TEXT NOT NULL, ing TEXT NOT NULL, has TEXT NOT NULL, vegan_ing TEXT NOT NULL, vegan_has TEXT NOT NULL,
  price INTEGER NOT NULL, min INTEGER NOT NULL, cap INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'selling' CHECK(status IN ('selling','short','on','off')), steps INTEGER NOT NULL DEFAULT 0, spent INTEGER);
CREATE UNIQUE INDEX IF NOT EXISTS menus_live ON menus(night_id, cook_id) WHERE status!='off';
CREATE TABLE IF NOT EXISTS temps(id INTEGER PRIMARY KEY, menu_id INTEGER NOT NULL, step INTEGER NOT NULL, f REAL NOT NULL, at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS shopped(menu_id INTEGER NOT NULL, item INTEGER NOT NULL, PRIMARY KEY(menu_id, item));
CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, night_id INTEGER NOT NULL, key TEXT NOT NULL, asked TEXT NOT NULL, way TEXT NOT NULL CHECK(way IN ('bike','pickup')), slot TEXT NOT NULL, address TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('paying','paid','failed')), created INTEGER NOT NULL, UNIQUE(user_id, key));
CREATE TABLE IF NOT EXISTS payments(id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL, menu_id INTEGER NOT NULL, key TEXT NOT NULL UNIQUE, amount INTEGER NOT NULL CHECK(amount > 0), account TEXT NOT NULL, customer TEXT NOT NULL, card TEXT NOT NULL,
  ref TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'new' CHECK(status IN ('new','held','paid','failed','undo','void')), taken INTEGER NOT NULL DEFAULT 0, fee INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS lines(id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL, menu_id INTEGER NOT NULL, payment_id INTEGER NOT NULL, style TEXT NOT NULL CHECK(style IN ('classic','vegan')), qty INTEGER NOT NULL CHECK(qty > 0), price INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'held' CHECK(status IN ('held','paid','asking','answering','swapped','refunded','failed')), from_line INTEGER, tries INTEGER NOT NULL DEFAULT 0, packed_at INTEGER, out_at INTEGER, done_at INTEGER);
CREATE TABLE IF NOT EXISTS refunds(id INTEGER PRIMARY KEY, line_id INTEGER NOT NULL UNIQUE, payment_id INTEGER NOT NULL, amount INTEGER NOT NULL, why TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'due' CHECK(status IN ('due','done')));
CREATE INDEX IF NOT EXISTS lines_menu ON lines(menu_id, status);
CREATE INDEX IF NOT EXISTS lines_order ON lines(order_id);
CREATE INDEX IF NOT EXISTS payments_order ON payments(order_id);`;
const TABLES = ['meta', 'users', 'sessions', 'tries', 'cooks', 'nights', 'menus', 'temps', 'shopped', 'orders', 'payments', 'lines', 'refunds'];

/** The launch dish this cook is making, unless they've changed to one of their own. */
export const launchDish = (c: Row) => DISHES.find(d => d.id === c.id && d.dish === c.dish);
export const planOf = (c: Row): any[][] => launchDish(c)?.plan ?? PLAN;
/** The first day a Colorado registration is no longer good. */
export const regEnds = (day: string) => day && `${+day.slice(0, 4) + 1}${day.slice(4)}`;

export class Town extends DurableObject<Env> {
  testDesk: boolean;
  /** The online copy only its owner can open. src/private.ts has already checked who's asking. */
  privateCopy: boolean;
  #filled: Promise<void> | undefined;
  pay: Payments;
  /** Payments under way right now. Anything mid-payment and not in here was cut off by a restart. */
  #work = new Map<string, Promise<void>>();
  #settling: Promise<void> | null = null;
  #again: Promise<void> | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    refuseLiveKeys(env as unknown as Row);
    this.testDesk = env.TEST_DESK === '1';
    this.privateCopy = !!env.ACCESS_AUD;
    this.pay = env.STRIPE_SECRET_KEY ? new StripePayments(env.STRIPE_SECRET_KEY) : new PretendPayments(this.bank());
    ctx.storage.sql.exec(SCHEMA);
  }
  bank() { return this.env.PRETEND_STRIPE.get(this.env.PRETEND_STRIPE.idFromName('bank')); }

  all(q: string, ...a: any[]): Row[] { return this.ctx.storage.sql.exec(q, ...a).toArray() as Row[]; }
  one(q: string, ...a: any[]): Row | undefined { return this.all(q, ...a)[0]; }
  tx<T>(f: () => T): T { return this.ctx.storage.transactionSync(f); }
  meta(k: string) { return this.one('SELECT v FROM meta WHERE k=?', k)?.v as string | undefined; }
  setMeta(k: string, v: string | number) { this.all('INSERT OR REPLACE INTO meta VALUES(?,?)', k, String(v)); }
  wipe() { this.tx(() => TABLES.forEach(t => this.all('DELETE FROM ' + t))); }

  /** The real clock, unless the test desk has set its own. */
  now() { return (this.testDesk && Number(this.meta('now'))) || Date.now(); }

  /** The private copy starts itself with the sample town. On a Mac, scripts/start.mjs does this. */
  fill() { return this.#filled ??= this.meta('now') ? Promise.resolve() : seed(this, 'selling').catch(e => { this.#filled = undefined; throw e; }); }

  async fetch(req: Request) { return handle(this, req); }
  async alarm() { await this.tick(); }

  // ---- The calendar ----

  /** Brings the town up to the present. Safe to run any number of times. */
  async tick() {
    this.tx(() => { for (let i = 0; this.#step(this.now()); i++) if (i > 999) throw new Error('The calendar is stuck'); });
    await this.settle();
    if (!this.testDesk) await this.ctx.storage.setAlarm(this.#nextStop());
  }
  #nextStop() {
    const n = this.night()!, now = Date.now();
    if (this.#waiting()) return now + 60_000; // money still has to move: try again in a minute
    return [checkAt(n.date), chooseBy(n.date), closeAt(n.date), endAt(n.date)].find(t => t > now) ?? now + 3_600_000;
  }
  night() { return this.one('SELECT * FROM nights WHERE done=0 ORDER BY date LIMIT 1'); }

  #step(now: number): boolean {
    const n = this.night();
    if (!n) { this.all('INSERT INTO nights(date) VALUES(?)', nightAfter(addDays(dateOf(now), -1))); return true; }
    if (!n.checked && now >= checkAt(n.date)) { this.#check(n); return true; }
    if (n.checked && !n.closed) {
      const short = this.all("SELECT * FROM menus WHERE night_id=? AND status='short'", n.id);
      if (short.length && now >= chooseBy(n.date)) { short.forEach(m => this.letGo(m)); return true; }
      if (now >= closeAt(n.date)) { this.all('UPDATE nights SET closed=1 WHERE id=?', n.id); return true; }
    }
    // Once orders are closed, an alert nobody answered is money back.
    const open = this.all("SELECT l.id FROM lines l JOIN menus m ON m.id=l.menu_id JOIN nights n ON n.id=m.night_id WHERE n.closed=1 AND l.status='asking'");
    if (open.length) { open.forEach(l => this.refundLine(l.id, 'no answer')); return true; }
    if (n.closed && now >= endAt(n.date)) {
      // Packed for pickup means it was on the porch, and on the bike means it got there unless the rider said not.
      // Food that never left a kitchen is money back.
      const left = this.all("SELECT l.id, l.packed_at, l.out_at, o.way FROM lines l JOIN orders o ON o.id=l.order_id JOIN menus m ON m.id=l.menu_id WHERE m.night_id=? AND l.status='paid' AND l.done_at IS NULL", n.id);
      for (const l of left) if (l.out_at || (l.packed_at && l.way === 'pickup')) this.all('UPDATE lines SET done_at=? WHERE id=?', endAt(n.date), l.id); else this.refundLine(l.id, 'never came');
      this.all('UPDATE nights SET done=1 WHERE id=?', n.id);
      return true;
    }
    return false;
  }

  /** One week out: cooks at their minimum are on, short cooks choose. Nobody there? The night moves. */
  #check(n: Row) {
    const menus = this.all("SELECT * FROM menus WHERE night_id=? AND status!='off'", n.id);
    if (menus.some(m => m.status === 'on')) {
      this.all("UPDATE menus SET status='short' WHERE night_id=? AND status='selling'", n.id);
      this.all('UPDATE nights SET checked=1 WHERE id=?', n.id);
      return;
    }
    // moved_order is the last order placed before the move: those neighbors can take their money back.
    const date = nightAfter(n.date);
    this.all('UPDATE nights SET date=?, moved_from=CASE WHEN ? THEN date END, moved_order=(SELECT coalesce(max(id),0) FROM orders) WHERE id=?', date, menus.length, n.id);
    // A registration that runs out before the new night takes that cook off it.
    for (const m of menus) if (this.missing(this.one('SELECT * FROM cooks WHERE id=?', m.cook_id)!, date).length) this.letGo(m);
    // Nobody's cooking this month, so an open alert has nothing to swap to. Its money goes back now.
    const back = ALL_SHORT === 'refund' ? ['paid', 'asking'] : ['asking'];
    this.all("SELECT l.id, l.status FROM lines l JOIN menus m ON m.id=l.menu_id WHERE m.night_id=?", n.id)
      .forEach(l => back.includes(l.status) && this.refundLine(l.id, 'night moved'));
  }

  // ---- Plates ----

  sold(menuId: number): number { return this.one("SELECT coalesce(sum(qty),0) n FROM lines WHERE menu_id=? AND status='paid'", menuId)!.n; }
  /** Plates sold plus plates someone is paying for this second. */
  taken(menuId: number): number { return this.one("SELECT coalesce(sum(qty),0) n FROM lines WHERE menu_id=? AND status IN ('paid','held')", menuId)!.n; }
  flip(menuId: number) {
    const m = this.one('SELECT * FROM menus WHERE id=?', menuId)!;
    if ((m.status === 'selling' || m.status === 'short') && this.sold(menuId) >= m.min) this.all("UPDATE menus SET status='on' WHERE id=?", menuId);
  }
  /** This cook isn't cooking: every neighbor with a plate from them gets asked. */
  letGo(m: Row) {
    this.all("UPDATE menus SET status='off' WHERE id=?", m.id);
    this.all("UPDATE lines SET status='asking' WHERE menu_id=? AND status='paid'", m.id);
  }
  /** Marks one line refunded and queues the money. A line can only be refunded once. */
  refundLine(id: number, why: string) {
    const l = this.one("UPDATE lines SET status='refunded' WHERE id=? AND status IN ('paid','asking') RETURNING *", id);
    if (l) this.all('INSERT INTO refunds(line_id, payment_id, amount, why) VALUES(?,?,?,?)', l.id, l.payment_id, l.qty * l.price, why);
    return !!l;
  }

  /** Finds a menu that can take this many more plates, or says why not. */
  #reserve(night: Row, cookId: string, qty: number, seen: number) {
    const m = this.one('SELECT m.*, c.cook, c.account FROM menus m JOIN cooks c ON c.id=m.cook_id WHERE m.night_id=? AND m.cook_id=? ORDER BY m.id DESC LIMIT 1', night.id, cookId);
    if (!m || m.status === 'off') throw new Oops(m ? `${m.cook}’s not cooking this month.` : 'That dish isn’t on the menu.');
    // A menu's dish, words and price never change once it's up. A cook who changes them gets a new menu.
    if (m.id !== seen) throw new Oops(`${m.cook} changed the menu. Take another look.`);
    const left = m.cap - this.taken(m.id);
    if (qty > left) throw new Oops(left > 0 ? `Only ${left} left from ${m.cook}.` : `${m.cook} just sold out.`, 409, { cook: cookId, left: Math.max(0, left) });
    return m;
  }
  #payment(orderId: number, m: Row, amount: number, key: string, user: Row) {
    return this.one('INSERT INTO payments(order_id, menu_id, key, amount, account, customer, card) VALUES(?,?,?,?,?,?,?) RETURNING id', orderId, m.id, key, amount, m.account, user.customer, user.card)!.id as number;
  }

  // ---- Paying ----

  /** One checkout, one payment per cook. Pressing Pay twice with the same key is one order. */
  async order(user: Row, o: { key: string; night: string; items: { cook: string; menu: number; style: string; qty: number }[]; way: string; slot: string; address: string; card: string; total: number }) {
    const asked = JSON.stringify([o.way, o.slot, o.way === 'bike' ? o.address : '', o.items.map(i => [i.cook, i.menu, i.style, i.qty].join()).sort()]);
    const seen = this.one('SELECT id, asked FROM orders WHERE user_id=? AND key=?', user.id, o.key);
    // `other` means the plate changed since that press, so what's on it now was not ordered.
    if (seen) { await this.#work.get('order' + seen.id); return { ...this.outcome(seen.id), other: seen.asked !== asked }; }
    const { id, payments } = this.tx(() => {
      const night = this.night()!;
      if (night.closed) throw new Oops('Orders are closed for this one.');
      if (night.date !== o.night) throw new Oops(`Dinner’s ${longDay(night.date)} now. Take another look at your plate.`);
      if (!user.card) throw new Oops('Add a card first.', 400);
      if (o.way === 'bike' && !user.address) throw new Oops('Where should the bike go?', 400);
      // The screen says which card and porch it showed. Another tab may have saved different ones since.
      if (o.card !== user.card_name || (o.way === 'bike' && o.address !== user.address)) throw new Oops('Your card or address changed in another tab. You weren’t charged. Take another look.');
      const id = this.one("INSERT INTO orders(user_id, night_id, key, asked, way, slot, address, status, created) VALUES(?,?,?,?,?,?,?,'paying',?) RETURNING id",
        user.id, night.id, o.key, asked, o.way, o.slot, o.way === 'bike' ? user.address : '', this.now())!.id as number;
      const payments: number[] = [];
      let total = 0;
      for (const cook of new Set(o.items.map(i => i.cook))) {
        const mine = o.items.filter(i => i.cook === cook), qty = mine.reduce((a, i) => a + i.qty, 0);
        const m = this.#reserve(night, cook, qty, mine[0].menu);
        const pid = this.#payment(id, m, qty * m.price, `grubonia:${this.#run()}:${id}:${m.id}`, user);
        for (const i of mine) {
          if (i.menu !== m.id) throw new Oops(`${m.cook} changed the menu. Take another look.`);
          if (i.style === 'vegan' && !m.vegan_ing) throw new Oops('There’s no vegan version of that one.', 400);
          this.all('INSERT INTO lines(order_id, menu_id, payment_id, style, qty, price) VALUES(?,?,?,?,?,?)', id, m.id, pid, i.style, i.qty, m.price);
        }
        payments.push(pid); total += qty * m.price;
      }
      if (total !== o.total) throw new Oops('A price changed. Take another look at your plate.', 409, { total });
      return { id, payments };
    });
    await this.#track('order' + id, async () => {
      const ok = await this.#collect(payments);
      this.tx(() => {
        this.all('UPDATE orders SET status=? WHERE id=?', ok ? 'paid' : 'failed', id);
        this.all("SELECT * FROM lines WHERE order_id=? AND status='held'", id).forEach(l => ok ? this.#land(l) : this.all("UPDATE lines SET status='failed' WHERE id=?", l.id));
      });
    });
    await this.tick();
    return this.outcome(id);
  }
  /** Payment keys include this, so starting the sample town over never reuses an old key. */
  #run() { let r = this.meta('run'); if (!r) this.setMeta('run', r = crypto.randomUUID().slice(0, 8)); return r; }
  outcome(orderId: number) {
    const o = this.one('SELECT status FROM orders WHERE id=?', orderId)!, lines = this.all("SELECT status FROM lines WHERE order_id=? AND status NOT IN ('failed','held')", orderId).map(l => l.status);
    return {
      order: orderId, status: o.status, gone: lines.length > 0 && lines.every(s => s === 'refunded' || s === 'swapped'), touched: lines.some(s => s !== 'paid'),
      owed: !!this.one("SELECT 1 FROM refunds r JOIN lines l ON l.id=r.line_id WHERE l.order_id=? AND r.status='due'", orderId),
      undoing: !!this.one("SELECT 1 FROM payments WHERE order_id=? AND (status='undo' OR (status='void' AND taken=1))", orderId),
    };
  }
  async #track(name: string, job: () => Promise<void>) {
    const p = job().finally(() => this.#work.delete(name));
    this.#work.set(name, p);
    await p;
  }
  /** A paid line joins its menu, gets asked if the cook dropped out while it was being paid, or goes back if dinner's already over. */
  #land(l: Row) {
    const m = this.one('SELECT m.status, n.done FROM menus m JOIN nights n ON n.id=m.night_id WHERE m.id=?', l.menu_id)!;
    this.all('UPDATE lines SET status=? WHERE id=?', m.status === 'off' ? 'asking' : 'paid', l.id);
    if (m.done) this.refundLine(l.id, 'never came'); else this.flip(l.menu_id);
  }
  #charge(p: Row): Charge { return { key: p.key, account: p.account, amount: p.amount, customer: p.customer, card: p.card, group: String(p.order_id), ref: p.ref }; }

  /** Holds every payment, then takes them all. If anything fails, every one is undone. */
  async #collect(ids: number[]): Promise<boolean> {
    const get = (id: number) => this.#charge(this.one('SELECT * FROM payments WHERE id=?', id)!);
    let ok = true;
    try {
      for (const id of ids) {
        // Marked before the call: if the answer never comes back, there may be a hold to undo.
        this.all("UPDATE payments SET status='held' WHERE id=?", id);
        const r = await this.pay.hold(get(id));
        if (!r.ok) { this.all("UPDATE payments SET status='failed' WHERE id=?", id); ok = false; break; }
        this.all('UPDATE payments SET ref=? WHERE id=?', r.ref, id);
      }
      if (ok) for (const id of ids) {
        const { fee } = await this.pay.take(get(id));
        this.all("UPDATE payments SET status='paid', taken=1, fee=? WHERE id=?", fee, id);
      }
    } catch (e) { console.warn('payment stopped:', (e as Error).message); ok = false; }
    if (!ok) this.#cancel(ids);
    return ok;
  }
  /** Payments never sent are simply dropped. Any that might exist at the bank get undone. */
  #cancel(ids: number[]) {
    for (const id of ids) this.all("UPDATE payments SET status=CASE status WHEN 'new' THEN 'failed' ELSE 'undo' END WHERE id=? AND status IN ('new','held','paid')", id);
  }

  // ---- Answering an alert ----

  /** Swap one dish for another. The new cook is paid first, then the old payment goes back. */
  async swap(user: Row, lineId: number, cookId: string, menu: number, style: string) {
    const { line, fresh, payment } = this.tx(() => {
      const line = this.#asked(user, lineId), night = this.one('SELECT n.* FROM nights n JOIN orders o ON o.night_id=n.id WHERE o.id=?', line.order_id)!;
      if (night.closed) throw new Oops('Orders are closed. Your money’s on its way back.');
      const m = this.#reserve(night, cookId, line.qty, menu);
      if (m.status !== 'on') throw new Oops(`${m.cook} isn’t a sure thing yet. Pick another.`);
      if (style === 'vegan' && !m.vegan_ing) throw new Oops('There’s no vegan version of that one.', 400);
      this.all("UPDATE lines SET status='answering', tries=tries+1 WHERE id=?", line.id);
      const payment = this.#payment(line.order_id, m, line.qty * m.price, `grubonia:${this.#run()}:swap:${line.id}:${line.tries + 1}`, user);
      const fresh = this.one('INSERT INTO lines(order_id, menu_id, payment_id, style, qty, price, from_line) VALUES(?,?,?,?,?,?,?) RETURNING *', line.order_id, m.id, payment, style, line.qty, m.price, line.id)!;
      return { line, fresh, payment };
    });
    let ok = false;
    await this.#track('line' + line.id, async () => {
      ok = await this.#collect([payment]);
      this.tx(() => {
        this.all("UPDATE lines SET status='asking' WHERE id=?", line.id);
        if (!ok) { this.all("UPDATE lines SET status='failed' WHERE id=?", fresh.id); return; }
        this.#land(fresh);
        this.refundLine(line.id, 'swapped');
        this.all("UPDATE lines SET status='swapped' WHERE id=?", line.id);
      });
    });
    await this.tick();
    if (!ok) throw new Oops('That card didn’t go through, so nothing changed. Try again, or take your money back.', 402);
  }
  moneyBack(user: Row, lineId: number) { this.tx(() => this.refundLine(this.#asked(user, lineId).id, 'asked')); }
  #asked(user: Row, lineId: number) {
    const l = this.one('SELECT l.* FROM lines l JOIN orders o ON o.id=l.order_id WHERE l.id=? AND o.user_id=?', lineId, user.id);
    if (!l) throw new Oops('We can’t find that one.', 404);
    if (l.status !== 'asking') throw new Oops('You already answered this one.', 409);
    return l;
  }
  /** The night moved a month: give back a plate bought before that, until cooks are counted again. */
  moneyBackMoved(user: Row, orderId: number) {
    this.tx(() => {
      const o = this.one('SELECT o.id, n.moved_order, n.checked FROM orders o JOIN nights n ON n.id=o.night_id WHERE o.id=? AND o.user_id=?', orderId, user.id);
      if (!o) throw new Oops('We can’t find that one.', 404);
      if (o.checked || o.id > (o.moved_order ?? 0)) throw new Oops('This plate is set for its night.');
      this.all("SELECT id FROM lines WHERE order_id=? AND status IN ('paid','asking')", orderId).forEach(l => this.refundLine(l.id, 'night moved'));
      // A cook who had just made it may not have any more.
      for (const m of this.all("SELECT * FROM menus WHERE status='on' AND id IN (SELECT menu_id FROM lines WHERE order_id=?)", orderId)) if (this.sold(m.id) < m.min) this.all("UPDATE menus SET status='selling' WHERE id=?", m.id);
    });
  }

  // ---- Money that still has to move ----

  /** Sends every refund and undoes every half-finished payment. Whatever fails is tried again next time. */
  settle(): Promise<void> {
    // One pass at a time, and one more for whatever turned up during it.
    if (this.#settling) return this.#again ??= this.#settling.then(() => { this.#again = null; return this.settle(); });
    return this.#settling = this.#settle().catch(e => console.error(e)).finally(() => { this.#settling = null; });
  }
  #waiting(): number { return this.one("SELECT (SELECT count(*) FROM refunds WHERE status='due') + (SELECT count(*) FROM payments WHERE status IN ('new','held','undo')) n")!.n; }
  async #settle() {
    this.tx(() => {
      for (const o of this.all("SELECT id FROM orders WHERE status='paying'")) if (!this.#work.has('order' + o.id)) {
        this.all("UPDATE orders SET status='failed' WHERE id=?", o.id);
        this.all("UPDATE lines SET status='failed' WHERE order_id=? AND status='held'", o.id);
        this.#cancel(this.all('SELECT id FROM payments WHERE order_id=?', o.id).map(p => p.id));
      }
      for (const l of this.all("SELECT id FROM lines WHERE status='answering'")) if (!this.#work.has('line' + l.id)) {
        this.#cancel(this.all("SELECT payment_id id FROM lines WHERE from_line=? AND status='held'", l.id).map(p => p.id));
        this.all("UPDATE lines SET status='failed' WHERE from_line=? AND status='held'", l.id);
        this.all("UPDATE lines SET status='asking' WHERE id=?", l.id);
      }
    });
    for (const p of this.all("SELECT * FROM payments WHERE status='undo'")) try {
      const r = await this.pay.undo(this.#charge(p));
      this.all("UPDATE payments SET status='void', taken=?, fee=? WHERE id=?", r.taken ? 1 : 0, r.fee, p.id);
    } catch (e) { console.warn('undo will be tried again:', (e as Error).message); }
    for (const r of this.all("SELECT r.id rid, r.line_id, r.amount back, p.* FROM refunds r JOIN payments p ON p.id=r.payment_id WHERE r.status='due'")) try {
      await this.pay.refund(this.#charge(r), `grubonia:${this.#run()}:refund:${r.line_id}`, r.back);
      this.all("UPDATE refunds SET status='done' WHERE id=?", r.rid);
    } catch (e) { console.warn('refund will be tried again:', (e as Error).message); }
  }

  // ---- The cook's side ----

  /** What's missing before this cook can sell. */
  missing(c: Row, nightDate?: string) {
    return [
      !(c.dish && c.price && c.get && c.ing && c.county) && 'dish', !c.class_on && 'class',
      !(c.reg_number && (!nightDate || nightDate < regEnds(c.reg_on))) && 'number',
      !!c.meat && !c.meat_ok && 'meat', !c.bank_ready && 'bank',
    ].filter(Boolean) as string[];
  }
  /** The next night that's still filling up. */
  nextOpen() { const n = this.night()!; return n.checked ? nightAfter(n.date) : n.date as string; }
  /** Puts the cook on it. */
  openMenu(c: Row) {
    return this.tx(() => {
      let n = this.night()!;
      const date = this.nextOpen();
      if (date !== n.date) {
        n = this.one('SELECT * FROM nights WHERE date=?', date) ?? this.one('INSERT INTO nights(date) VALUES(?) RETURNING *', date)!;
      }
      const missing = this.missing(c, n.date);
      if (missing.length) throw new Oops(missing[0] === 'number' ? 'Your menu opens once your Colorado number is in.' : 'Finish your papers first.', 409, { missing });
      if (this.one("SELECT 1 FROM menus WHERE night_id=? AND cook_id=? AND status!='off'", n.id, c.id)) throw new Oops('You’re already on the menu.');
      this.all('INSERT INTO menus(night_id, cook_id, dish, get, ing, has, vegan_ing, vegan_has, price, min, cap) VALUES(?,?,?,?,?,?,?,?,?,?,?)', n.id, c.id, c.dish, c.get, c.ing, c.has, c.vegan_ing, c.vegan_has, c.price, c.min, c.cap);
      return n;
    });
  }
  setNumbers(c: Row, m: Row | undefined, min: number, cap: number) {
    this.tx(() => {
      const taken = m ? this.taken(m.id) : 0;
      if (min < MENU.minLow || min > MENU.minHigh || cap > MENU.capHigh || cap < min) throw new Oops('Those numbers don’t work together.', 400);
      if (m) {
        if (m.status === 'off' || this.one('SELECT closed FROM nights WHERE id=?', m.night_id)!.closed) throw new Oops('It’s too late to change that.');
        if (min !== m.min && m.status !== 'selling') throw new Oops(m.status === 'on' ? 'You’re cooking! That one’s settled.' : 'Choose below: cook anyway, or let them swap.');
        if (cap < taken) throw new Oops(`You’ve already sold ${taken}.`);
        this.all('UPDATE menus SET min=?, cap=? WHERE id=?', min, cap, m.id);
        this.flip(m.id);
      }
      this.all('UPDATE cooks SET min=?, cap=? WHERE id=?', min, cap, c.id);
    });
  }
  choose(m: Row, cookAnyway: boolean) {
    this.tx(() => {
      if (m.status !== 'short') throw new Oops('That’s already settled.');
      if (cookAnyway) this.all("UPDATE menus SET status='on' WHERE id=?", m.id); else this.letGo(m);
    });
  }
  dropOut(m: Row) {
    this.tx(() => {
      if (m.status === 'off') throw new Oops('You’re already out.');
      if (this.one('SELECT done FROM nights WHERE id=?', m.night_id)!.done || this.one('SELECT 1 FROM lines WHERE menu_id=? AND (out_at IS NOT NULL OR done_at IS NOT NULL)', m.id)) throw new Oops('Dinner’s already out the door.');
      this.letGo(m);
    });
  }

  // ---- Does every dollar add up? ----

  /** Compares three things: what people have on their plates, what the app recorded, and what the bank says. */
  async audit() {
    const app = (by: string) => `SELECT ${by} who, sum(p.amount*p.taken) charged, sum(p.fee*p.taken) fees, sum(CASE WHEN p.status='void' THEN p.amount*p.taken ELSE 0 END) + sum((SELECT coalesce(sum(amount),0) FROM refunds r WHERE r.payment_id=p.id AND r.status='done')) back`;
    const live = "status IN ('paid','asking','answering')";
    const neighbors = this.all(`${app('o.user_id')}, u.name FROM payments p JOIN orders o ON o.id=p.order_id JOIN users u ON u.id=o.user_id GROUP BY o.user_id ORDER BY u.name`)
      .map(r => ({ name: r.name, charged: r.charged, back: r.back, plates: this.one(`SELECT coalesce(sum(qty*price),0) n FROM lines l JOIN orders o ON o.id=l.order_id WHERE o.user_id=? AND l.${live}`, r.who)!.n }));
    const bank: Row[] | null = this.pay.kind === 'pretend' ? await (this.bank() as any).books() : null;
    const cooks = this.all(`${app('m.cook_id')}, c.cook name, c.account FROM payments p JOIN menus m ON m.id=p.menu_id JOIN cooks c ON c.id=m.cook_id GROUP BY m.cook_id ORDER BY c.cook`).map(r => {
      const b = bank?.find((x: Row) => x.account === r.account) ?? { taken: 0, refunded: 0, fees: 0 };
      return {
        name: r.name, account: r.account, charged: r.charged, back: r.back, fees: r.fees, spent: this.one('SELECT coalesce(sum(spent),0) n FROM menus WHERE cook_id=?', r.who)!.n,
        plates: this.one(`SELECT coalesce(sum(qty*l.price),0) n FROM lines l JOIN menus m ON m.id=l.menu_id WHERE m.cook_id=? AND l.${live}`, r.who)!.n,
        bank: bank && (b.taken === r.charged && b.refunded === r.back && b.fees === r.fees),
      };
    });
    const waiting = this.#waiting();
    const held = bank ? await this.bank().held() : 0;
    // Money at the bank that no cook here knows about, an alert left open after closing, or a plate nobody got is a mistake too.
    const stray = bank?.some(b => b.taken && !cooks.some(c => c.account === b.account)), stuck = this.one("SELECT 1 FROM lines l JOIN menus m ON m.id=l.menu_id JOIN nights n ON n.id=m.night_id WHERE (n.closed=1 AND l.status='asking') OR (n.done=1 AND l.status='paid' AND l.done_at IS NULL)");
    const ok = !waiting && !held && !stray && !stuck && neighbors.every(n => n.charged - n.back === n.plates) && cooks.every(c => c.bank !== false && c.charged - c.back === c.plates);
    return { ok, waiting, held, neighbors, cooks };
  }
}
