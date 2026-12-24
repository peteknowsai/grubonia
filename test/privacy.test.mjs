import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { next, start, until } from './help.mjs';

let app, desk;
before(async () => { app = await start(8133); desk = app.desk; });
after(() => app.stop());
beforeEach(() => desk.ok('desk/start', { scene: 'selling' }));
const as = name => app.person().be(name);

test('signed out, there are no names, orders, addresses or phones to see', async () => {
  const p = app.person(), seen = JSON.stringify(await p.ok('town'));
  assert.ok(!/Sample (Street|Lane|Court)|555-01|Paige/.test(seen), seen.match(/.{30}(Sample (Street|Lane|Court)|555-01|Paige).{10}/)?.[0]);
  for (const f of ['settings', 'app', 'eat', 'kitchen', 'ride', 'lib']) assert.ok(!/\b(14|27|31|8|52) Sample Lane|\d Sample Court|555-01(4[2-6]|9[01])/.test(await (await fetch(`${app.site}/${f}.js`)).text()), f + '.js has someone’s address or phone');
  for (const path of ['track', 'kitchen', 'ride', 'labels/linda']) assert.equal((await p.raw(path)).status, 401, path);
  for (const path of ['me', 'order', 'swap', 'money-back', 'kitchen/dish', 'kitchen/drop', 'ride/take']) assert.equal((await p.raw(path, {})).status, 401, path);
});

test('a neighbor can’t see or answer for another', async () => {
  const ada = await as('Ada'), sam = await as('Sam');
  await ada.ok('me', { card: 'pm_card_visa' });
  const { order } = await ada.order({ ben: 1 });
  await next(desk, 2);
  const line = (await ada.ok('track')).orders[0].lines[0].id;
  assert.equal((await sam.raw('swap', { line, cook: 'ellen' })).status, 404);
  assert.equal((await sam.raw('money-back', { line })).status, 404);
  assert.equal((await sam.raw('money-back-moved', { order })).status, 404);
  assert.ok(!JSON.stringify(await sam.ok('track')).includes('100 Sample Street'));
  assert.equal((await ada.ok('track')).orders[0].lines[0].asking, true);
});

test('neighbors and cooks can’t reach a kitchen, a ride or labels that aren’t theirs', async () => {
  const sam = await as('Sam'), ben = await as('Ben'), kit = await as('Kit');
  for (const path of ['kitchen', 'ride', 'labels/linda']) assert.equal((await sam.raw(path)).status, 403, path);
  for (const path of ['kitchen/open', 'kitchen/drop', 'kitchen/choose', 'kitchen/spent', 'ride/take', 'ride/got', 'ride/done']) assert.equal((await sam.raw(path, { cook: true, dollars: 1, order: 1 })).status, 403, path);
  assert.equal((await ben.raw('labels/linda')).status, 403);
  assert.equal((await kit.raw('labels/linda')).status, 403, 'not until Kit is the rider and orders are closed');
  const k = await ben.ok('kitchen'), seen = JSON.stringify(k);
  assert.ok(!/Linda|Sample Street/.test(seen.replace(JSON.stringify(k.town), '')), 'a cook sees names, not addresses, and only their own orders');
});

test('addresses: the rider from Friday until handover, pickup neighbors after close, nobody else', async () => {
  const remy = await as('Remy'), kit = await as('Kit'), ada = await as('Ada'), linda = await as('Linda');
  await ada.ok('me', { card: 'pm_card_visa' });
  await ada.order({ linda: 1 }, { way: 'pickup' });
  await remy.ok('ride/take', {});
  assert.equal((await kit.raw('ride/take', {})).status, 409);
  assert.ok(!JSON.stringify(await remy.ok('ride')).includes('Sample Street'), 'not before orders close');
  assert.ok(!JSON.stringify(await ada.ok('track')).includes('14 Sample Lane'), 'no porch address yet');
  await until(desk, '2027-06-05', 9);
  assert.ok(JSON.stringify(await remy.ok('ride')).includes('Sample Street'));
  assert.ok(!JSON.stringify(await kit.ok('ride')).includes('Sample Street'));
  assert.equal((await ada.ok('track')).orders[0].lines[0].porch, '14 Sample Lane');
  assert.ok(!JSON.stringify(await remy.ok('ride')).includes('100 Sample Street'), 'the rider doesn’t need a pickup neighbor’s address');
  assert.ok(!JSON.stringify((await linda.ok('kitchen')).menu).includes('Sample Street'));
  assert.equal((await remy.raw('labels/linda')).status, 200);
  assert.equal((await remy.raw('labels/ben')).status, 403, 'Ben isn’t cooking');
});

test('requests from another site, bad input and guessed passwords are refused', async () => {
  const ada = await as('Ada');
  assert.equal((await ada.raw('me', { address: 'x' }, { origin: 'http://evil.example' })).status, 403);
  assert.equal((await ada.raw('me', { address: 'x' }, { 'content-type': 'text/plain' })).status, 403);
  for (const qty of [0, -1, 1.5, '2', 1e9]) assert.equal((await ada.raw('order', { key: 'k'.repeat(12), night: '2027-06-06', items: [{ cook: 'linda', menu: 1, qty }], way: 'bike', slot: '6:00', total: 1500 })).status, 400);
  assert.equal((await ada.raw('me', { card: '4242424242424242' })).status, 400, 'card numbers are never accepted');
  const p = app.person();
  assert.equal((await p.raw('sign-up', { name: 'Real Person', phone: '970-222-3333', password: 'long-enough', address: '1 Main' })).status, 400, 'only 555-01 numbers');
  assert.equal((await p.raw('sign-in', { phone: '970-555-0100', password: 'sample-dinner' })).status, 200);
  for (let i = 0; i < 8; i++) assert.equal((await p.raw('sign-in', { phone: '970-555-0101', password: 'guess' + i })).status, 401);
  assert.equal((await p.raw('sign-in', { phone: '970-555-0101', password: 'sample-dinner' })).status, 429);
});

test('signing out ends the session', async () => {
  const ada = await as('Ada'), cookie = ada.cookie;
  await ada.ok('sign-out', {});
  ada.cookie = cookie;
  assert.equal((await ada.raw('track')).status, 401);
});
