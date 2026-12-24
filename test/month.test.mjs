// One whole pretend month: papers, selling, one cook short, swaps and refunds, cooking, handover, the books.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { DISHES } from '../public/settings.js';
import { start, until } from './help.mjs';

let app, desk;
before(async () => { app = await start(8134); desk = app.desk; });
after(() => app.stop());

test('the whole month', async () => {
  await desk.ok('desk/start', { scene: 'papers' });
  const who = {}; for (const n of ['Linda', 'Ellen', 'Nora', 'Russ', 'Ben', 'Remy']) who[n] = await app.person().be(n);

  // Papers. Nothing opens and nothing prints before the number.
  for (const d of DISHES) {
    const c = who[d.cook];
    assert.equal((await c.raw('kitchen/open', {})).status, 409);
    assert.equal((await c.raw(`labels/${d.id}`)).status, 403);
    assert.equal((await c.raw('kitchen/number', { number: 'SAMPLE-1', day: '2027-04-01' })).status, 409, 'class first');
    assert.equal((await c.raw('kitchen/class', { day: '2027-03-01', covers: false })).status, 400);
    await c.ok('kitchen/class', { day: '2027-03-01', covers: true });
    await c.ok('kitchen/applied', {});
    await c.ok('kitchen/bank', {});
    assert.deepEqual((await c.ok('kitchen')).missing, d.meat ? ['number', 'meat'] : ['number']);
    assert.equal((await c.raw('kitchen/open', {})).status, 409);
    assert.equal((await c.raw('kitchen/number', { number: 'CO-12345', day: '2027-04-01' })).status, 400, 'samples only');
    await c.ok('kitchen/number', { number: `SAMPLE-10${DISHES.indexOf(d)}`, day: '2027-04-01' });
    if (d.meat) { assert.equal((await c.raw('kitchen/open', {})).status, 409); await c.ok('kitchen/meat', {}); }
    await c.ok('kitchen/open', {});
  }
  assert.equal((await desk.ok('town')).town.dishes.length, 5);

  // Selling. 24 neighbors, some with several cooks on one plate. Ben ends short.
  const names = (await desk.ok('desk')).people.filter(p => !p.cook && !p.rider).map(p => p.name), neighbors = [];
  for (const [i, name] of names.entries()) {
    const p = await app.person().be(name);
    await p.ok('me', { card: 'pm_card_visa' });
    const plate = { linda: 1 + i % 2, ...(i % 2 ? { ellen: 1 } : { [i % 4 ? 'nora:vegan' : 'nora']: 2 }), ...(i % 3 ? { russ: 1 + i % 2 } : {}), ...(i % 5 === 0 ? { ben: 1 } : {}) };
    neighbors.push({ p, name, plate, r: await p.order(plate, { way: i % 4 === 3 ? 'pickup' : 'bike', slot: ['5:30', '6:00', '6:30'][i % 3] }) });
  }
  assert.ok(neighbors.every(n => n.r.status === 'paid'));
  let t = (await desk.ok('town')).town;
  assert.deepEqual(t.dishes.map(d => [d.id, d.sold, d.status]), [['linda', 36, 'on'], ['ellen', 12, 'on'], ['nora', 24, 'on'], ['russ', 24, 'on'], ['ben', 5, 'selling']]);

  // One week out Ben is short and lets the orders move.
  await until(desk, '2027-05-30', 9);
  assert.equal((await who.Ben.ok('kitchen')).menu.status, 'short');
  await who.Ben.ok('kitchen/choose', { cook: false });
  const asked = [];
  for (const n of neighbors) { const l = (await n.p.ok('track')).orders[0].lines.find(l => l.asking); if (l) asked.push({ ...n, l }); }
  assert.equal(asked.length, 5);
  await asked[0].p.ok('swap', { line: asked[0].l.id, cook: 'ellen' });                    // $1 more
  await asked[1].p.ok('swap', { line: asked[1].l.id, cook: 'nora', style: 'vegan' });     // $1 back
  await asked[2].p.ok('swap', { line: asked[2].l.id, cook: 'russ' });                 // $3 back
  await asked[3].p.ok('money-back', { line: asked[3].l.id });                            // refund
  await who.Remy.ok('ride/take', {});                                                    // asked[4] never answers
  await until(desk, '2027-06-04', 21);
  assert.equal((await asked[4].p.ok('track')).orders[0].back[0].why, 'no answer');

  // Sunday: pack.
  await until(desk, '2027-06-05', 9);
  assert.equal((await who.Linda.raw('kitchen/pack', { line: 1 })).status, 409, 'not a day early');
  const on = ['Linda', 'Ellen', 'Nora', 'Russ'], groceries = { Linda: 118.4, Ellen: 96, Nora: 71.25, Russ: 54 };
  for (const c of on) {
    await who[c].ok('kitchen/spent', { dollars: groceries[c] });
  }
  await until(desk, '2027-06-06', 14);
  for (const c of on) {
    const k = (await who[c].ok('kitchen')).menu;
    // Labels: one a box, sorted by cook, same count as the plates.
    const L = await who.Remy.ok(`labels/${c.toLowerCase()}`);
    assert.equal(L.labels.reduce((a, l) => a + l.count, 0), k.sold);
    for (const l of L.labels) for (const f of ['dish', 'made', 'ing', 'full', 'county', 'phone', 'number']) assert.ok(l[f], f);
    assert.equal((await who.Remy.raw('ride/got', { cook: c.toLowerCase() })).status, 409, 'not packed yet');
    for (const o of k.orders) await who[c].ok('kitchen/pack', { line: o.line });
  }

  // Handover: one trip.
  await until(desk, '2027-06-06', 17, 30);
  for (const c of on) await who.Remy.ok('ride/got', { cook: c.toLowerCase() });
  await until(desk, '2027-06-06', 18);
  let ride = await who.Remy.ok('ride');
  assert.equal(ride.drops.length, 18);
  for (const d of ride.drops) { assert.match(d.address, /Sample Street/); await who.Remy.ok('ride/done', { order: d.id }); }
  assert.ok((await who.Remy.ok('ride')).drops.every(d => d.done && !d.address));
  for (const c of on) for (const o of (await who[c].ok('kitchen')).menu.orders.filter(o => o.way === 'pickup')) await who[c].ok('kitchen/handed', { line: o.line });
  for (const n of neighbors) assert.ok((await n.p.ok('track')).orders[0].lines.every(l => l.stage === 5), n.name);

  // Every dollar.
  await until(desk, '2027-06-07', 9);
  const { audit } = await desk.ok('desk'), price = Object.fromEntries(DISHES.map(d => [d.id, d.price * 100]));
  assert.ok(audit.ok, JSON.stringify(audit));
  const change = [100, -100, -300, -1700, -1700]; // what each of the five answers did to their bill
  for (const n of neighbors) {
    const first = Object.entries(n.plate).reduce((a, [k, q]) => a + price[k.split(':')[0]] * q, 0), i = asked.findIndex(a => a.name === n.name), a = audit.neighbors.find(x => x.name === n.name);
    assert.equal(a.charged - a.back, first + (i < 0 ? 0 : change[i]), n.name);
  }
  const sold = { Linda: 36, Ellen: 13, Nora: 25, Russ: 25, Ben: 0 };
  for (const c of audit.cooks) {
    const d = DISHES.find(d => d.cook === c.name);
    assert.equal(c.charged - c.back, sold[c.name] * d.price * 100, c.name);
    if (c.name === 'Ben') continue;
    const m = (await who[c.name].ok('kitchen')).money;
    assert.equal(m.kept, c.charged - c.back - c.fees - Math.round(groceries[c.name] * 100), c.name);
    await who[c.name].ok('kitchen/open', {});
  }
  const paid = audit.neighbors.reduce((a, n) => a + n.charged - n.back, 0), got = audit.cooks.reduce((a, c) => a + c.charged - c.back, 0);
  assert.equal(paid, got);
  t = (await desk.ok('town')).town;
  assert.equal(t.night.date, '2027-07-04'); assert.equal(t.dishes.length, 4);
  console.log(`# neighbors paid $${paid / 100}, cooks were paid $${got / 100}`);
});

test('two hours is a goal: dinner can still be handed over after it, and the rider says if it couldn’t be', async () => {
  await desk.ok('desk/start', { scene: 'selling' });
  const linda = await app.person().be('Linda'), remy = await app.person().be('Remy');
  await remy.ok('ride/take', {}); await until(desk, '2027-06-06', 17);
  const k = (await linda.ok('kitchen')).menu, back = async () => (await desk.ok('desk')).audit.cooks.find(c => c.name === 'Linda').back;
  for (const o of k.orders) await linda.ok('kitchen/pack', { line: o.line });
  const first = (await remy.ok('ride')).drops[0].id;
  assert.equal((await remy.raw('ride/missed', { order: first })).status, 409, 'not on the bike yet');
  await remy.ok('ride/got', { cook: 'linda' });
  await until(desk, '2027-06-06', 21);
  const [a, b] = (await remy.ok('ride')).drops.filter(d => d.out && !d.done), none = await back();
  await remy.ok('ride/done', { order: a.id });
  assert.ok((await remy.ok('ride')).drops.find(d => d.id === a.id).done, 'four hours on is still dinner');
  assert.equal((await remy.raw('ride/missed', { order: a.id })).status, 409, 'not once it’s handed over');
  assert.equal(await back(), none, 'the clock alone gives nothing back');
  await remy.ok('ride/missed', { order: b.id, lines: b.lines });
  const one = await back();
  assert.ok(one > none);
  // The rider forgets to tap for the rest. Those were on the bike, so the cook keeps those sales.
  assert.ok((await remy.ok('ride')).drops.some(d => d.aboard));
  await until(desk, '2027-06-07', 9);
  assert.equal(await back(), one);
  assert.ok((await desk.ok('desk')).audit.ok);
});

test('one dish waiting on a slow kitchen: the rider can give up on one and still bring the other', async () => {
  await desk.ok('desk/start', { scene: 'selling' });
  const linda = await app.person().be('Linda'), ellen = await app.person().be('Ellen'), remy = await app.person().be('Remy'), ada = await app.person().be('Ada');
  await ada.ok('me', { card: 'pm_card_visa' });
  const { order } = await ada.order({ linda: 1, ellen: 1 });
  await remy.ok('ride/take', {}); await until(desk, '2027-06-06', 17);
  const pack = async cook => { const k = (await cook.ok('kitchen')).menu; for (const o of k.orders) await cook.ok('kitchen/pack', { line: o.line }); };
  await pack(linda); await remy.ok('ride/got', { cook: 'linda' });
  assert.equal((await remy.raw('ride/done', { order })).status, 409, 'not with a dish still in a kitchen');
  // They agree to give back the tamales just as the gyros come aboard: nothing goes back until they look again.
  const { lines } = (await remy.ok('ride')).drops.find(d => d.id === order);
  await pack(ellen); await remy.ok('ride/got', { cook: 'ellen' });
  assert.equal((await remy.raw('ride/missed', { order, lines })).status, 409, 'not a dish they didn’t agree to');
  assert.equal((await desk.ok('desk')).audit.neighbors.find(n => n.name === 'Ada Sample').back, 0);
});

test('money back for one dish leaves the other to be brought', async () => {
  await desk.ok('desk/start', { scene: 'selling' });
  const linda = await app.person().be('Linda'), ellen = await app.person().be('Ellen'), remy = await app.person().be('Remy'), ada = await app.person().be('Ada');
  await ada.ok('me', { card: 'pm_card_visa' });
  const { order } = await ada.order({ linda: 1, ellen: 1 });
  await remy.ok('ride/take', {}); await until(desk, '2027-06-06', 17);
  const pack = async cook => { const k = (await cook.ok('kitchen')).menu; for (const o of k.orders) await cook.ok('kitchen/pack', { line: o.line }); };
  await pack(linda); await remy.ok('ride/got', { cook: 'linda' });
  const { lines } = (await remy.ok('ride')).drops.find(d => d.id === order);
  await remy.ok('ride/missed', { order, lines });
  await pack(ellen); await remy.ok('ride/got', { cook: 'ellen' });
  assert.equal((await remy.raw('ride/missed', { order, lines })).status, 409, 'the same press again gives nothing more back');
  await remy.ok('ride/done', { order });
  const { audit } = await desk.ok('desk'), a = audit.neighbors.find(n => n.name === 'Ada Sample');
  assert.ok(audit.ok); assert.deepEqual([a.charged, a.back], [3300, 1500]);
});

test('a town with no cooks doesn’t say dinner moved', async () => {
  await desk.ok('desk/start', { scene: 'papers' }); await until(desk, '2027-06-01', 9);
  assert.equal((await desk.ok('town')).town.night.moved, null);
});

test('two boxes for one neighbor are packed and handed over one at a time', async () => {
  await desk.ok('desk/start', { scene: 'selling' });
  const nora = await app.person().be('Nora'), ada = await app.person().be('Ada');
  await ada.ok('me', { card: 'pm_card_visa' });
  const { order } = await ada.order({ nora: 1, 'nora:vegan': 1 }, { way: 'pickup' });
  await until(desk, '2027-06-06', 17);
  const mine = async () => (await nora.ok('kitchen')).menu.orders.filter(o => o.id === order);
  await nora.ok('kitchen/pack', { line: (await mine())[0].line });
  assert.deepEqual((await mine()).map(o => o.packed), [true, false]);
  await until(desk, '2027-06-07', 9);
  const { audit } = await desk.ok('desk'), a = audit.neighbors.find(n => n.name === 'Ada Sample');
  assert.ok(audit.ok); assert.deepEqual([a.charged, a.back], [3200, 1600]);
});
