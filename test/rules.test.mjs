import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import test from 'node:test';
import { STATE } from '../public/settings.js';
import { StripePayments, refuseLiveKeys } from '../src/payments.ts';
import { at, checkAt, chooseBy, closeAt, dateOf, endAt, nightAfter } from '../src/time.ts';

const den = t => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Denver', dateStyle: 'short', timeStyle: 'short' }).format(t);

test('nights are first Sundays', () => {
  assert.deepEqual(['2027-01-01', '2027-01-03', '2027-05-31', '2027-06-06', '2027-12-05'].map(nightAfter), ['2027-01-03', '2027-02-07', '2027-06-06', '2027-07-04', '2028-01-02']);
});
test('check day, cutoff and midnight read the same on a Denver clock across clock changes', () => {
  // The clocks go back on the night itself (November 7, 2027), and forward between check day and dinner in a March-style week.
  for (const [night, check, close] of [['2027-06-06', '2027-05-30', '2027-06-04'], ['2027-11-07', '2027-10-31', '2027-11-05'], ['2027-03-14', '2027-03-07', '2027-03-12']]) {
    assert.equal(den(checkAt(night)), check + ' 09:00');
    assert.equal(den(closeAt(night)), close + ' 21:00');
    assert.equal(chooseBy(night) - checkAt(night), 24 * 3_600_000);
    assert.equal(dateOf(endAt(night) - 1), night);
    assert.notEqual(dateOf(endAt(night)), night);
  }
  assert.equal(endAt('2027-11-07') - at('2027-11-07', 0), 25 * 3_600_000);
  assert.equal(endAt('2027-03-14') - at('2027-03-14', 0), 23 * 3_600_000);
});
test('the state’s words are word for word', () => {
  assert.equal(STATE.label, 'This product was produced in a home kitchen that is not subject to state licensure or inspection and that may also process common food allergens such as tree nuts, peanuts, eggs, soy, wheat, milk, sesame, fish, and crustacean shellfish. This product is not intended for resale.');
  assert.equal(STATE.website, 'This product was produced in a home kitchen that is not subject to state licensure or inspection. This product is not intended for resale.');
});

// Built at run time so no secret scanner mistakes this file for a leak.
const LIVE = ['sk', 'live', '51Fake000000'].join('_'), TEST = ['sk', 'test', '51Fake000000'].join('_');
test('a live Stripe key is refused wherever it is', () => {
  assert.throws(() => refuseLiveKeys({ ANYTHING: LIVE }), /live Stripe key/);
  assert.throws(() => refuseLiveKeys({ X: 'a\nOTHER=' + LIVE.replace('sk', 'rk') }), /live Stripe key/);
  assert.throws(() => refuseLiveKeys({ STRIPE_SECRET_KEY: 'something' }), /not a test key/);
  assert.throws(() => new StripePayments(LIVE), /live Stripe key/);
  refuseLiveKeys({ STRIPE_SECRET_KEY: TEST, OTHER: 1 });
});
test('the app does not start with a live Stripe key', () => {
  for (const name of ['STRIPE_SECRET_KEY', 'SOME_OTHER_KEY']) {
    const r = spawnSync('node', ['scripts/start.mjs'], { env: { ...process.env, [name]: LIVE, PORT: '8199', GRUBONIA_DATA: mkdtempSync('/tmp/grubonia-') }, encoding: 'utf8', timeout: 20_000 });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /Not starting.*live Stripe key/);
    assert.ok(!r.stderr.includes(LIVE), 'the key itself is never printed');
  }
});

// Stripe itself was never called. This checks the requests the adapter would send.
function fakeStripe(answers = {}) {
  const sent = [];
  const f = async (url, o) => {
    const path = url.replace('https://api.stripe.com', ''), key = `${o.method} ${path.split('?')[0]}`;
    sent.push({ key, account: o.headers['stripe-account'], idem: o.headers['idempotency-key'], body: o.body ?? '' });
    const base = { 'POST /v1/payment_methods': { id: 'pm_copy' }, 'POST /v1/payment_intents': { id: 'pi_1', status: 'requires_capture' }, 'POST /v1/payment_intents/pi_1/capture': { id: 'pi_1', status: 'succeeded', latest_charge: { balance_transaction: { fee: 74 } } },
      'GET /v1/payment_intents/pi_1': { id: 'pi_1', status: 'requires_capture' }, 'POST /v1/payment_intents/pi_1/cancel': { id: 'pi_1', status: 'canceled' }, 'POST /v1/refunds': { id: 're_1', status: 'succeeded' }, 'GET /v1/refunds': { data: [] }, 'GET /v1/payment_intents': { data: [] },
      'POST /v2/core/accounts': { id: 'acct_new' }, 'POST /v2/core/account_links': { url: 'https://connect.stripe.com/x' } };
    const [status, body] = answers[key] ?? [200, { livemode: false, ...base[key] }];
    return new Response(JSON.stringify(body), { status });
  };
  return { sent, pay: new StripePayments(TEST, f) };
}
const CHARGE = { key: 'grubonia:x:1:2', account: 'acct_cook', amount: 1500, customer: 'cus_1', card: 'pm_1', group: '1', ref: '' };
test('Stripe adapter: holds then takes on the cook’s own account, with no Grubonia fee', async () => {
  const { sent, pay } = fakeStripe();
  const held = await pay.hold(CHARGE);
  assert.deepEqual(held, { ok: true, ref: 'pi_1' });
  assert.deepEqual(await pay.take({ ...CHARGE, ref: 'pi_1' }), { fee: 74 });
  await pay.refund({ ...CHARGE, ref: 'pi_1' }, 'refund:9', 1500);
  assert.ok(sent.every(s => s.account === 'acct_cook'), 'every money request names the cook’s account');
  assert.ok(sent.every(s => s.idem || s.key.startsWith('GET')), 'every money request can be repeated safely');
  assert.match(sent[1].body, /capture_method=manual/);
  assert.ok(!sent.some(s => /application_fee|transfer/.test(s.body)));
});
test('Stripe adapter: declines, undo and a live answer', async () => {
  const no = fakeStripe({ 'POST /v1/payment_intents': [402, { error: { type: 'card_error', message: 'declined' } }] });
  assert.deepEqual(await no.pay.hold(CHARGE), { ok: false, why: 'declined' });
  const undo = fakeStripe();
  assert.deepEqual(await undo.pay.undo({ ...CHARGE, ref: 'pi_1' }), { taken: false, fee: 0 });
  assert.equal(undo.sent.at(-1).key, 'POST /v1/payment_intents/pi_1/cancel');
  const taken = fakeStripe({ 'GET /v1/payment_intents/pi_1': [200, { id: 'pi_1', status: 'succeeded', latest_charge: { balance_transaction: { fee: 74 } } }] });
  assert.deepEqual(await taken.pay.undo({ ...CHARGE, ref: 'pi_1' }), { taken: true, fee: 74 });
  assert.equal(taken.sent.at(-1).key, 'POST /v1/refunds');
  const live = fakeStripe({ 'POST /v1/payment_methods': [200, { id: 'pm', livemode: true }] });
  await assert.rejects(live.pay.hold(CHARGE), /live mode/);
});
test('Stripe adapter: a lost answer never makes a new hold, and an old refund isn’t sent twice', async () => {
  const none = fakeStripe();
  assert.deepEqual(await none.pay.undo(CHARGE), { taken: false, fee: 0 });
  assert.ok(none.sent.every(s => s.key.startsWith('GET')), 'only looked');
  const stray = fakeStripe({ 'GET /v1/payment_intents': [200, { data: [{ id: 'pi_1', metadata: { key: CHARGE.key } }] }] });
  await stray.pay.undo(CHARGE);
  assert.equal(stray.sent.at(-1).key, 'POST /v1/payment_intents/pi_1/cancel');
  const done = fakeStripe({ 'GET /v1/refunds': [200, { data: [{ id: 're_1', status: 'succeeded', metadata: { key: 'refund:9' } }] }] });
  await done.pay.refund({ ...CHARGE, ref: 'pi_1' }, 'refund:9', 1500);
  assert.ok(!done.sent.some(s => s.key === 'POST /v1/refunds'));
  const failed = fakeStripe({ 'GET /v1/refunds': [200, { data: [{ id: 're_1', status: 'failed', metadata: { key: 'refund:9' } }] }] });
  await failed.pay.refund({ ...CHARGE, ref: 'pi_1' }, 'refund:9', 1500);
  assert.equal(failed.sent.at(-1).idem, 'refund:9:1', 'a refund that failed is sent again, with a fresh key');
});
test('Stripe adapter: money isn’t called returned until Stripe says it is', async () => {
  const TAKEN = [200, { id: 'pi_1', status: 'succeeded', latest_charge: { balance_transaction: { fee: 74 } } }], paid = { ...CHARGE, ref: 'pi_1' };
  for (const status of ['pending', 'requires_action', 'failed', 'canceled']) {
    const s = fakeStripe({ 'GET /v1/payment_intents/pi_1': TAKEN, 'POST /v1/refunds': [200, { id: 're_1', status }] });
    await assert.rejects(s.pay.undo(paid), new RegExp(status), 'undoing a failed checkout');
    await assert.rejects(s.pay.refund(paid, 'refund:9', 1500), new RegExp(status), 'an ordinary refund');
  }
  const waiting = fakeStripe({ 'GET /v1/refunds': [200, { data: [{ id: 're_1', status: 'pending', metadata: { key: 'refund:9' } }] }] });
  await assert.rejects(waiting.pay.refund(paid, 'refund:9', 1500), /pending/);
  assert.ok(!waiting.sent.some(s => s.key === 'POST /v1/refunds'), 'one on its way isn’t sent twice');
  const again = fakeStripe({ 'GET /v1/payment_intents/pi_1': TAKEN, 'GET /v1/refunds': [200, { data: [{ id: 're_1', status: 'failed', metadata: { key: CHARGE.key + ':undo' } }] }] });
  assert.deepEqual(await again.pay.undo(paid), { taken: true, fee: 74 });
  assert.equal(again.sent.at(-1).idem, CHARGE.key + ':undo:1');
  const stuck = fakeStripe({ 'POST /v1/payment_intents/pi_1/cancel': [200, { id: 'pi_1', status: 'processing' }] });
  await assert.rejects(stuck.pay.undo(paid), /not let go/);
});
test('Stripe adapter: a cook who comes back gets the account they started, not a second one', async () => {
  const a = fakeStripe(), first = await a.pay.openAccount('lupe', 'Lupe Archuleta', 'http://localhost/kitchen/papers');
  assert.equal(first.account, 'acct_new');
  const again = await a.pay.openAccount('lupe', 'Lupe Archuleta', 'http://localhost/kitchen/papers', 'acct_new');
  assert.equal(again.account, 'acct_new');
  assert.equal(a.sent.filter(s => s.key === 'POST /v2/core/accounts').length, 1);
});
