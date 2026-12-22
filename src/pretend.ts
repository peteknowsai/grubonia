// A pretend Stripe with its own books, so the app's numbers can be checked against something.
import { DurableObject } from 'cloudflare:workers';
import type { Outcome } from './payments.ts';

// Stripe's own test-card names where one exists.
export const PRETEND_CARDS: Record<string, string> = {
  pm_card_visa: 'Works, 4242',
  pm_card_visa_chargeDeclined: 'Declined, 0002',
  pretend_second_fails: 'Second cook fails, 9995',
  pretend_take_fails: 'Fails after one is charged, 0341',
};
const cardFee = (amount: number) => Math.round(amount * 0.029) + 30; // Stripe's standard US card price

export class PretendStripe extends DurableObject<Env> {
  #sql = this.ctx.storage.sql;
  constructor(ctx: DurableObjectState, env: Env) { super(ctx, env); this.#tables(); }
  #tables() {
    this.#sql.exec(`
      CREATE TABLE IF NOT EXISTS charges(key TEXT PRIMARY KEY, account TEXT, amount INTEGER, card TEXT, grp TEXT, status TEXT, fee INTEGER DEFAULT 0, refunded INTEGER DEFAULT 0);
      CREATE TABLE IF NOT EXISTS refunds(key TEXT PRIMARY KEY, charge TEXT, amount INTEGER);
      CREATE TABLE IF NOT EXISTS switches(name TEXT PRIMARY KEY, value INTEGER);`);
  }
  #one(key: string) { return this.#sql.exec<any>('SELECT * FROM charges WHERE key=?', key).toArray()[0]; }
  #switch(name: string) { return this.#sql.exec<any>('SELECT value FROM switches WHERE name=?', name).toArray()[0]?.value ?? 0; }
  /** Behaves like a network call: takes a moment, and can be switched off. */
  async #network() {
    const wait = this.#switch('wait');
    if (wait) await new Promise(r => setTimeout(r, wait));
    if (this.#switch('down')) throw new Error('Pretend Stripe is switched off');
  }
  setSwitch(name: 'wait' | 'down', value: number) { this.#sql.exec('INSERT OR REPLACE INTO switches VALUES(?,?)', name, value); }
  open(cook: string) { return 'acct_pretend_' + cook; }
  async hold(key: string, account: string, amount: number, card: string, grp: string): Promise<Outcome> {
    await this.#network();
    const seen = this.#one(key);
    if (!seen) {
      const others = this.#sql.exec<any>("SELECT count(*) n FROM charges WHERE grp=? AND status IN ('held','taken')", grp).one().n;
      const no = card === 'pm_card_visa_chargeDeclined' || !(card in PRETEND_CARDS) || (card === 'pretend_second_fails' && others > 0);
      this.#sql.exec('INSERT INTO charges(key,account,amount,card,grp,status) VALUES(?,?,?,?,?,?)', key, account, amount, card, grp, no ? 'declined' : 'held');
    }
    return this.#one(key).status === 'declined' ? { ok: false, why: 'declined' } : { ok: true, ref: 'pi_pretend_' + key };
  }
  async take(key: string) {
    await this.#network();
    const c = this.#one(key);
    if (c?.status === 'held') {
      if (c.card === 'pretend_take_fails' && this.#sql.exec<any>("SELECT count(*) n FROM charges WHERE grp=? AND status='taken'", c.grp).one().n) throw new Error('The bank changed its mind');
      this.#sql.exec("UPDATE charges SET status='taken', fee=? WHERE key=?", cardFee(c.amount), key);
    } else if (c?.status !== 'taken') throw new Error('Nothing held under that key');
    return { fee: cardFee(c.amount) };
  }
  async undo(key: string) {
    await this.#network();
    const c = this.#one(key);
    if (c?.status === 'held') this.#sql.exec("UPDATE charges SET status='void' WHERE key=?", key);
    else if (c?.status === 'taken') this.#give(c, key + ':undo', c.amount - c.refunded);
    return { taken: c?.status === 'taken', fee: (c?.fee ?? 0) as number };
  }
  async refund(charge: string, key: string, amount: number) {
    await this.#network();
    const c = this.#one(charge);
    if (c?.status !== 'taken') throw new Error('That charge was never taken');
    this.#give(c, key, amount);
  }
  #give(c: any, key: string, amount: number) {
    if (amount <= 0 || this.#sql.exec('SELECT 1 FROM refunds WHERE key=?', key).toArray().length) return;
    if (c.refunded + amount > c.amount) throw new Error('Refund is more than the charge');
    // Like Stripe, the card fee is not given back with a refund.
    this.ctx.storage.transactionSync(() => {
      this.#sql.exec('INSERT INTO refunds VALUES(?,?,?)', key, c.key, amount);
      this.#sql.exec('UPDATE charges SET refunded=refunded+? WHERE key=?', amount, c.key);
    });
  }
  /** What the bank's own books say, per cook account. */
  books() {
    return this.#sql.exec<any>(`SELECT account, count(*) charges, sum(amount) taken, sum(refunded) refunded, sum(fee) fees FROM charges WHERE status='taken' GROUP BY account ORDER BY account`).toArray();
  }
  held() { return this.#sql.exec<any>("SELECT count(*) n FROM charges WHERE status='held'").one().n as number; }
  refundCount() { return this.#sql.exec<any>('SELECT count(*) n FROM refunds').one().n as number; }
  wipe() { this.#sql.exec('DROP TABLE charges; DROP TABLE refunds; DROP TABLE switches;'); this.#tables(); }
}
