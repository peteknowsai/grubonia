// One way to move money, whoever does it. Every charge is made on the cook's own account:
// Grubonia never holds money and takes no fee. A plate is held on every account first and
// charged only when every hold worked.
import type { PretendStripe } from './pretend.ts';

export type Charge = { key: string; account: string; amount: number; customer: string; card: string; group: string; ref: string };
export type Outcome = { ok: true; ref: string } | { ok: false; why: string };

export interface Payments {
  kind: 'pretend' | 'stripe-test';
  /** Opens the cook's account, or picks up the one they started. `url` is where the cook finishes, if there's more to do. */
  openAccount(cook: string, name: string, back: string, started?: string): Promise<{ account: string; url?: string }>;
  accountReady(account: string): Promise<boolean>;
  saveCard(user: string, token: string, customer: string): Promise<{ customer: string; card: string }>;
  hold(c: Charge): Promise<Outcome>;
  /** Takes the held money. Returns the card fee the cook paid. */
  take(c: Charge): Promise<{ fee: number }>;
  /** Leaves the neighbor uncharged, whatever state the charge got to. Safe to repeat. Says if money had moved. */
  undo(c: Charge): Promise<{ taken: boolean; fee: number }>;
  /** Safe to repeat with the same key: the money goes back once. */
  refund(c: Charge, key: string, amount: number): Promise<void>;
}

/** Throws if any setting holds a live Stripe key, or a Stripe key that isn't a test key. */
export function refuseLiveKeys(settings: Record<string, unknown>) {
  for (const [name, value] of Object.entries(settings)) {
    if (typeof value !== 'string') continue;
    if (/(sk|rk|pk)_live_/i.test(value)) throw new Error(`${name} holds a live Stripe key. Grubonia runs on test payments only.`);
    if (name === 'STRIPE_SECRET_KEY' && value && !/^(sk|rk)_test_/.test(value)) throw new Error('STRIPE_SECRET_KEY is not a test key. Grubonia runs on test payments only.');
  }
}

export class PretendPayments implements Payments {
  kind = 'pretend' as const;
  #bank: DurableObjectStub<PretendStripe>;
  constructor(bank: DurableObjectStub<PretendStripe>) { this.#bank = bank; }
  async openAccount(cook: string) { return { account: await this.#bank.open(cook) }; }
  async accountReady() { return true; }
  async saveCard(user: string, token: string) { return { customer: 'pretend_' + user, card: token }; }
  async hold(c: Charge) { return await this.#bank.hold(c.key, c.account, c.amount, c.card, c.group); }
  async take(c: Charge) { return await this.#bank.take(c.key); }
  async undo(c: Charge) { return await this.#bank.undo(c.key); }
  async refund(c: Charge, key: string, amount: number) { await this.#bank.refund(c.key, key, amount); }
}

type Json = Record<string, any>;
const form = (o: Json, prefix = ''): [string, string][] => Object.entries(o).flatMap(([k, v]) => {
  const name = prefix ? `${prefix}[${k}]` : k;
  return v && typeof v === 'object' ? form(v, name) : [[name, String(v)] as [string, string]];
});

/** Stripe Connect, direct charges, test keys only. Not yet run against Stripe itself: this project has no test key. */
export class StripePayments implements Payments {
  kind = 'stripe-test' as const;
  #key: string;
  #fetch: typeof fetch;
  constructor(key: string, fetcher: typeof fetch = (...a) => fetch(...a)) {
    refuseLiveKeys({ STRIPE_SECRET_KEY: key });
    if (!key) throw new Error('No Stripe test key.');
    this.#key = key; this.#fetch = fetcher;
  }
  async #call(method: 'GET' | 'POST', path: string, body: Json = {}, o: { account?: string; key?: string; json?: boolean } = {}): Promise<Json> {
    const headers: Record<string, string> = { authorization: 'Bearer ' + this.#key };
    if (o.account) headers['stripe-account'] = o.account;
    if (o.key) headers['idempotency-key'] = o.key;
    if (o.json) { headers['content-type'] = 'application/json'; headers['stripe-version'] = '2026-11-18.endive'; }
    else if (method === 'POST') headers['content-type'] = 'application/x-www-form-urlencoded';
    const query = method === 'GET' && Object.keys(body).length ? '?' + new URLSearchParams(form(body)) : '';
    const res = await this.#fetch('https://api.stripe.com' + path + query, { method, headers, body: method === 'GET' ? undefined : o.json ? JSON.stringify(body) : new URLSearchParams(form(body)).toString() });
    const out = await res.json() as Json;
    if (!res.ok) throw Object.assign(new Error(out.error?.message || 'Stripe said no'), { type: out.error?.type, code: out.error?.code });
    if (out.livemode === true) throw new Error('Stripe answered in live mode. Stopping.');
    return out;
  }
  async openAccount(cook: string, name: string, back: string, started = '') {
    // shortcut: sample cooks have no email, so Stripe gets a made-up one. Ask for a real one before real cooks.
    const id = started || (await this.#call('POST', '/v2/core/accounts', {
      contact_email: cook + '@example.com', display_name: name, dashboard: 'full', identity: { country: 'us', entity_type: 'individual' },
      configuration: { merchant: { capabilities: { card_payments: { requested: true } } } },
      defaults: { currency: 'usd', responsibilities: { fees_collector: 'stripe', losses_collector: 'stripe' } },
    }, { key: 'account:' + cook, json: true })).id as string;
    const link = await this.#call('POST', '/v2/core/account_links', { account: id, use_case: { type: 'account_onboarding', account_onboarding: { configurations: ['merchant'], refresh_url: back, return_url: back } } }, { json: true });
    return { account: id, url: link.url as string };
  }
  async accountReady(account: string) { return !!(await this.#call('GET', '/v1/accounts/' + account)).charges_enabled; }
  async saveCard(user: string, token: string, customer: string) {
    const id = customer || (await this.#call('POST', '/v1/customers', { description: 'Grubonia sample ' + user }, { key: 'customer:' + user })).id;
    const setup = await this.#call('POST', '/v1/setup_intents', { customer: id, payment_method: token, confirm: true, usage: 'off_session', payment_method_types: ['card'] });
    if (setup.status !== 'succeeded') throw Object.assign(new Error('Card not saved'), { type: 'card_error' });
    return { customer: id as string, card: setup.payment_method as string };
  }
  async #hold(c: Charge) {
    // The same keys give back the same card copy and the same hold, so this can be repeated.
    const card = await this.#call('POST', '/v1/payment_methods', { customer: c.customer, payment_method: c.card }, { account: c.account, key: c.key + ':card' });
    return this.#call('POST', '/v1/payment_intents', {
      amount: c.amount, currency: 'usd', payment_method: card.id, payment_method_types: ['card'],
      capture_method: 'manual', confirm: true, off_session: true, metadata: { plate: c.group, key: c.key },
    }, { account: c.account, key: c.key });
  }
  async hold(c: Charge): Promise<Outcome> {
    try {
      const pi = await this.#hold(c);
      if (pi.status === 'requires_capture') return { ok: true, ref: pi.id };
      await this.#release(c, pi);
      return { ok: false, why: 'declined' };
    } catch (e: any) {
      if (e.type === 'card_error') return { ok: false, why: 'declined' };
      throw e;
    }
  }
  async take(c: Charge) {
    const pi = await this.#call('POST', `/v1/payment_intents/${c.ref}/capture`, { expand: ['latest_charge.balance_transaction'] }, { account: c.account, key: c.key + ':take' });
    if (pi.status !== 'succeeded') throw new Error('Stripe did not take the payment');
    return { fee: pi.latest_charge?.balance_transaction?.fee ?? 0 };
  }
  async #release(c: Charge, pi: Json) {
    if (pi.status === 'succeeded') await this.refund({ ...c, ref: pi.id }, c.key + ':undo', c.amount);
    // No repeat key: canceling twice does nothing, and a key would only repeat an old error.
    else if (pi.status !== 'canceled' && (await this.#call('POST', `/v1/payment_intents/${pi.id}/cancel`, {}, { account: c.account })).status !== 'canceled') throw new Error('Stripe has not let go of that hold yet');
  }
  async undo(c: Charge) {
    const none = { taken: false, fee: 0 };
    // No ref means the answer to the hold never reached us. Look for it; never make a new one.
    // shortcut: looks through the cook's latest 100 payments. An older stray hold falls off by itself within a week.
    const ref = c.ref || (await this.#call('GET', '/v1/payment_intents', { limit: 100 }, { account: c.account })).data.find((p: Json) => p.metadata?.key === c.key)?.id;
    if (!ref) return none;
    const pi = await this.#call('GET', '/v1/payment_intents/' + ref, { expand: ['latest_charge.balance_transaction'] }, { account: c.account });
    await this.#release(c, pi);
    return pi.status === 'succeeded' ? { taken: true, fee: pi.latest_charge?.balance_transaction?.fee ?? 0 } : none;
  }
  async refund(c: Charge, key: string, amount: number) {
    // Stripe forgets repeat keys after a day, so look before sending one again.
    const sent = await this.#call('GET', '/v1/refunds', { payment_intent: c.ref, limit: 100 }, { account: c.account });
    const mine = sent.data.filter((r: Json) => r.metadata?.key === key);
    // One that's still on its way is waited for, not sent again. One that failed is sent again with a fresh key, or Stripe repeats the failure.
    const r = mine.find((r: Json) => r.status !== 'failed' && r.status !== 'canceled')
      ?? await this.#call('POST', '/v1/refunds', { payment_intent: c.ref, amount, metadata: { key } }, { account: c.account, key: mine.length ? `${key}:${mine.length}` : key });
    // shortcut: a bank can still send back a refund that succeeded, days later. Listen for Stripe's refund.failed before using real money.
    if (r.status !== 'succeeded') throw new Error(`Stripe says that refund is ${r.status}`);
  }
}
