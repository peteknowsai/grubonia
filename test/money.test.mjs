import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { dish, next, start, until } from './help.mjs';

let app, desk;
before(async () => { app = await start(8131); desk = app.desk; });
after(() => app.stop());
beforeEach(() => desk.ok('desk/start', { scene: 'selling' }));
const as = name => app.person().be(name);
const withCard = async (name, card = 'pm_card_visa') => { const p = await as(name); await p.ok('me', { card }); return p; };
const books = async () => { const d = await desk.ok('desk'); assert.ok(d.audit.ok, JSON.stringify(d.audit)); return d.audit; };
const row = (a, name, who = 'neighbors') => a[who].find(n => n.name.startsWith(name));
const alertOf = async p => (await p.ok('track')).orders.flatMap(o => o.lines).find(l => l.asking);

test('two people press Pay for the last plate: one gets it', async () => {
  const names = ['Ada', 'Paige', 'Sam', 'June', 'Theo', 'Ruth', 'Walt', 'Ivy', 'Gus', 'Lena'], people = await Promise.all(names.map(n => withCard(n)));
  assert.equal(dish(await desk.ok('town'), 'russ').left, 6);
  const got = await Promise.all(people.map(p => p.order({ russ: 1 })));
  assert.equal(got.filter(r => r.status === 'paid' || r.status === 200).length + got.filter(r => r.status === 409).length, 10);
  const m = dish(await desk.ok('town'), 'russ');
  assert.deepEqual([m.sold, m.left], [30, 0]);
  const late = await people[0].order({ russ: 1 });
  assert.equal(late.status, 409); assert.match(late.error, /sold out/);
  await books();
});

test('pressing Pay five times is one order and one charge', async () => {
  const ada = await withCard('Ada'), key = crypto.randomUUID();
  const got = await Promise.all([1, 2, 3, 4, 5].map(() => ada.order({ linda: 2, ellen: 1 }, { key })));
  assert.equal(new Set(got.map(r => r.order)).size, 1);
  assert.equal(row(await books(), 'Ada').charged, 4800);
  assert.equal((await ada.ok('track')).orders.length, 1);
});

test('the same key with a different plate says the first one went through, and buys nothing', async () => {
  const ada = await withCard('Ada'), key = crypto.randomUUID();
  assert.equal((await ada.order({ linda: 1, ellen: 1 }, { key })).other, undefined);
  assert.equal((await ada.order({ ellen: 1, linda: 1 }, { key })).other, false, 'the same plate in another order');
  const r = await ada.order({ russ: 1 }, { key });
  assert.deepEqual([r.status, r.other], ['paid', true]);
  await ada.ok('me', { address: '155 Sample Street' });
  assert.equal((await ada.order({ linda: 1, ellen: 1 }, { key })).other, true, 'the same plate to a new address isn’t the one that was paid for');
  assert.equal(row(await books(), 'Ada').charged, 3300);
});

test('a card or address another tab saved since is never used without a look', async () => {
  const ada = await withCard('Ada', 'pm_card_visa_chargeDeclined'), { me } = (await ada.ok('town')).town, shown = { address: me.address, card: me.card }, key = crypto.randomUUID();
  await ada.ok('me', { card: 'pm_card_visa' });
  assert.match((await ada.order({ linda: 1 }, { ...shown, key })).error, /changed in another tab/);
  await ada.ok('me', { address: '155 Sample Street' });
  assert.equal((await ada.order({ linda: 1 }, { address: shown.address, key })).status, 409);
  assert.equal(row(await books(), 'Ada'), undefined, 'nothing was even tried');
  assert.equal((await ada.order({ linda: 1 }, { address: shown.address, way: 'pickup', key })).status, 'paid', 'a pickup doesn’t need the porch');
  await ada.ok('me', { card: 'pm_card_visa_chargeDeclined' });
  const again = await ada.order({ linda: 1 }, { way: 'pickup', key });
  assert.deepEqual([again.status, again.other], ['paid', false], 'the first try is still found');
  assert.equal(row(await books(), 'Ada').charged, 1500);
});

test('every dollar back is counted, a swapped dish included, and a refunded order isn’t called paid', async () => {
  const ada = await withCard('Ada'), russ = await as('Russ'), key = crypto.randomUUID();
  const { gone, touched } = await ada.order({ ben: 1 }, { key });
  assert.deepEqual([gone, touched], [false, false]);
  await next(desk, 2);
  await ada.ok('swap', { line: (await alertOf(ada)).id, cook: 'russ' });
  const swapped = await ada.order({ ben: 1 }, { key });
  assert.deepEqual([swapped.gone, swapped.touched, swapped.owed], [false, true, false]);
  await russ.ok('kitchen/drop', {}); await desk.ok('desk/bank', { down: true });
  await ada.ok('money-back', { line: (await alertOf(ada)).id });
  const back = async () => (await ada.ok('track')).orders[0].back.map(r => [r.amount, r.done]);
  assert.deepEqual(await back(), [[1700, true], [1400, false]]);
  let r = await ada.order({ ben: 1 }, { key }); assert.deepEqual([r.gone, r.owed], [true, true]);
  await desk.ok('desk/bank', { down: false });
  assert.deepEqual(await back(), [[1700, true], [1400, true]]);
  r = await ada.order({ ben: 1 }, { key }); assert.deepEqual([r.gone, r.owed], [true, false]);
  assert.equal(row(await books(), 'Ada').back, 3100);
});

test('a declined card buys nothing and frees the plates', async () => {
  const ada = await withCard('Ada', 'pm_card_visa_chargeDeclined'), before = dish(await desk.ok('town'), 'linda').left;
  const r = await ada.order({ linda: 3 });
  assert.equal(r.status, 'failed');
  assert.equal(dish(r, 'linda').left, before);
  assert.equal(row(await books(), 'Ada').charged, 0);
  await ada.ok('me', { card: 'pm_card_visa' });
  assert.equal((await ada.order({ linda: 3 })).status, 'paid');
});

test('one cook’s payment fails: the neighbor isn’t charged for any of it', async () => {
  const ada = await withCard('Ada', 'pretend_second_fails');
  const r = await ada.order({ linda: 1, ellen: 1, russ: 1 });
  assert.equal(r.status, 'failed'); assert.equal(r.undoing, false);
  const a = row(await books(), 'Ada');
  assert.deepEqual([a.charged, a.back, a.plates], [0, 0, 0]);
  assert.deepEqual((await ada.ok('track')).orders, []);
});

test('one payment fails after another was taken: the taken one goes back', async () => {
  const ada = await withCard('Ada', 'pretend_take_fails');
  assert.equal((await ada.order({ linda: 1, ellen: 1 })).status, 'failed');
  const a = row(await books(), 'Ada');
  assert.deepEqual([a.charged, a.back, a.plates], [1500, 1500, 0]);
});

test('a price the neighbor didn’t see is never charged', async () => {
  const ada = await withCard('Ada');
  assert.equal((await ada.order({ linda: 1 }, { total: 1400 })).status, 409);
  await books();
});

test('a cook who changes the dish or the price gets a new menu: an old plate is never charged for it', async () => {
  const ada = await withCard('Ada'), ben = await as('Ben'), had = dish(await ada.ok('town'), 'ben').menu;
  const change = async (name, price) => {
    await ben.ok('kitchen/drop', {});
    await ben.ok('kitchen/dish', { dish: name, price, get: 'One bowl', ing: 'Shrimp, cream (milk)', has: 'Contains shellfish and milk', county: 'Delta', meat: false });
    await ben.ok('kitchen/open', {});
  };
  await change('Shrimp bisque', 17);
  const { me } = (await ada.ok('town')).town, at = { address: me.address, card: me.card };
  const pay = (menu, total) => ada.raw('order', { key: crypto.randomUUID(), night: '2027-06-06', way: 'bike', slot: '6:00', ...at, total, items: [{ cook: 'ben', menu, style: 'classic', qty: 1 }] });
  assert.equal((await pay(had, 1700)).status, 409, 'same price, different dish');
  await change('Shrimp bisque', 59);
  assert.equal((await pay(had, 5900)).status, 409, 'different price');
  const now = dish(await ada.ok('town'), 'ben');
  assert.deepEqual([now.price, now.sold, now.sticker], [5900, 0, null], 'the old picture doesn’t follow the new dish');
  const mixed = await ada.raw('order', { key: crypto.randomUUID(), night: '2027-06-06', way: 'bike', slot: '6:00', ...at, total: 11800, items: [now.menu, had].map(menu => ({ cook: 'ben', menu, style: 'classic', qty: 1 })) });
  assert.equal(mixed.status, 409, 'one current plate can’t carry an old one along');
  assert.equal((await pay(now.menu, 5900)).status, 'paid');
  assert.ok((await alertOfAnyone()).some(l => l.short === 'Ramen'), 'people asked about the ramen still see ramen');
  await books();
  async function alertOfAnyone() { const out = []; for (const n of ['Paige', 'Sam', 'June', 'Theo', 'Ruth', 'Walt', 'Ivy', 'Gus', 'Lena', 'Otis', 'Meg', 'Hank', 'Nell', 'Roy', 'Cora', 'Abe', 'Dot', 'Felix', 'Wren', 'Iris', 'Joan', 'Kip', 'Lou']) out.push(...(await (await as(n)).ok('track')).orders.flatMap(o => o.lines.filter(l => l.asking))); return out; }
});

test('dinner that never came is money back at midnight; a pickup left on the porch isn’t', async () => {
  const ada = await withCard('Ada'), linda = await as('Linda');
  const { order } = await ada.order({ linda: 1, ellen: 1 }, { way: 'pickup' });
  await until(desk, '2027-06-06', 17, 20);
  for (const f of [160, 0, 0, 150]) await linda.ok('kitchen/step', { step: (await linda.ok('kitchen')).menu.steps, f });
  await linda.ok('kitchen/pack', { line: (await linda.ok('kitchen')).menu.orders.find(o => o.id === order).line });
  await until(desk, '2027-06-07', 9);
  const a = await books(), A = row(a, 'Ada');
  assert.deepEqual([A.charged, A.back, A.plates], [3300, 1800, 1500]);
  assert.equal(a.neighbors.reduce((n, x) => n + x.plates, 0), 1500, 'nobody else pays for a dinner that wasn’t made');
  assert.ok(!JSON.stringify(await ada.ok('track')).includes('Sample Lane'), 'the porch address goes away after the night');
});

test('money back after a move can’t leave a cook on with too few plates', async () => {
  await desk.ok('desk/start', { scene: 'quiet' }); await next(desk);
  const linda = await as('Linda'), ellen = await as('Ellen'), { menu } = await linda.ok('kitchen');
  await ellen.ok('kitchen/numbers', { min: 6, cap: 24 });
  await linda.ok('kitchen/numbers', { min: menu.sold, cap: menu.cap });
  assert.equal((await linda.ok('kitchen')).menu.status, 'on');
  const names = (await linda.ok('kitchen')).menu.orders, one = await as(names[0].name);
  await one.ok('money-back-moved', { order: names[0].id });
  assert.equal((await linda.ok('kitchen')).menu.status, 'selling');
  await next(desk);
  const last = names.at(-1);
  assert.equal((await (await as(last.name)).raw('money-back-moved', { order: last.id })).status, 409, 'not once cooks are counted');
  await books();
});

test('a pay page left open while dinner moves a month doesn’t buy the new month', async () => {
  await desk.ok('desk/start', { scene: 'quiet' });
  const ada = await withCard('Ada'), { town } = await ada.ok('town');
  await next(desk);
  assert.equal((await ada.order({ linda: 1 }, { night: town.night.date })).status, 409);
  assert.equal((await ada.order({ linda: 1 })).status, 'paid');
  await books();
});

test('papers have to cover every dinner a cook is on, not just the next one', async () => {
  const linda = await as('Linda'), ben = await as('Ben');
  await next(desk, 2); // Ben is off June and opens July
  await ben.ok('kitchen/open', {});
  assert.equal((await ben.raw('kitchen/number', { number: 'SAMPLE-0005', day: '2026-06-20' })).status, 400);
  await linda.ok('kitchen/number', { number: 'SAMPLE-0001', day: '2026-06-20' }); // good through June 6, and she isn't on July
  await until(desk, '2027-06-07', 9);
  assert.equal((await linda.raw('kitchen/open', {})).status, 409);
});

test('a registration that runs out before the new night takes the cook off, with money back', async () => {
  await desk.ok('desk/start', { scene: 'quiet' });
  const linda = await as('Linda');
  await until(desk, '2028-02-06', 12); // the night before this one moves to March 5; Linda registered February 20, 2027
  await until(desk, '2028-02-28', 12);
  const k = await linda.ok('kitchen');
  assert.ok(k.missing.includes('number')); assert.equal(k.menu.status, 'off');
  assert.equal((await linda.raw('kitchen/open', {})).status, 409);
  assert.equal((await linda.raw('kitchen/number', { number: 'SAMPLE-0001', day: '2027-02-20' })).status, 400);
  await linda.ok('kitchen/number', { number: 'SAMPLE-0001', day: '2028-02-21' });
  await linda.ok('kitchen/open', {});
  assert.equal(row(await books(), 'Linda', 'cooks').plates, 0);
});

test('swaps to a dearer and a cheaper dish; the difference is right to the dollar', async () => {
  const ada = await withCard('Ada'), sam = await withCard('Sam');
  await ada.order({ ben: 2 }); await sam.order({ ben: 1 });
  await next(desk, 2);
  let l = await alertOf(ada);
  assert.equal((await ada.raw('swap', { line: l.id, cook: 'ben' })).status, 409, 'can’t swap to a cook who’s off');
  await ada.ok('swap', { line: l.id, cook: 'ellen' });
  l = await alertOf(sam);
  const before = row((await desk.ok('desk')).audit, 'Sam');
  await sam.ok('swap', { line: l.id, cook: 'russ' });
  const a = await books(), A = row(a, 'Ada'), M = row(a, 'Sam');
  assert.deepEqual([A.charged - A.back, A.plates], [3600, 3600]);
  assert.equal((before.charged - before.back) - (M.charged - M.back), 300);
  assert.deepEqual((await ada.ok('track')).orders[0].swaps.map(s => s.more), [200]);
});

test('a swap whose card fails changes nothing, and can still be refunded', async () => {
  const ada = await withCard('Ada');
  await ada.order({ ben: 1 }); await next(desk, 2);
  await ada.ok('me', { card: 'pm_card_visa_chargeDeclined' });
  const l = await alertOf(ada);
  assert.equal((await ada.raw('swap', { line: l.id, cook: 'ellen' })).status, 402);
  assert.equal((await alertOf(ada)).id, l.id);
  await ada.ok('money-back', { line: l.id });
  const a = row(await books(), 'Ada');
  assert.deepEqual([a.charged, a.back], [1700, 1700]);
});

test('two devices answer one alert at once: one answer counts', async () => {
  for (const [first, second] of [[['swap', { cook: 'ellen' }], ['money-back', {}]], [['money-back', {}], ['swap', { cook: 'ellen' }]], [['swap', { cook: 'ellen' }], ['swap', { cook: 'russ' }]], [['money-back', {}], ['money-back', {}]]]) {
    await desk.ok('desk/start', { scene: 'selling' });
    const phone = await withCard('Ada'), laptop = await as('Ada');
    await phone.order({ ben: 1 }); await next(desk, 2);
    const line = (await alertOf(phone)).id, { town } = await phone.ok('town');
    for (const x of [first, second]) if (x[1].cook) x[1].menu = town.dishes.find(d => d.id === x[1].cook).menu;
    const got = await Promise.all([phone.raw(first[0], { line, ...first[1] }), laptop.raw(second[0], { line, ...second[1] })]);
    assert.deepEqual(got.map(r => r.status).sort(), [200, 409]);
    await books();
  }
});

test('unanswered alerts are refunded once at the Friday cutoff, however often the job runs', async () => {
  const ada = await withCard('Ada');
  await ada.order({ ben: 2, linda: 1 }); await next(desk, 2);
  await until(desk, '2027-06-04', 20, 59);
  assert.ok(await alertOf(ada), 'still open a minute before');
  await until(desk, '2027-06-04', 21);
  await Promise.all(Array.from({ length: 12 }, () => desk.ok('desk')));
  await until(desk, '2027-06-05', 9);
  const a = await books(), A = row(a, 'Ada'), ben = a.cooks.find(c => c.name === 'Ben');
  assert.deepEqual([A.charged, A.back, A.plates], [4900, 3400, 1500]);
  assert.deepEqual([ben.charged, ben.back], [15300 + 3400, 15300 + 3400]);
  assert.ok(ben.fees > 0, 'the card fee stays spent, as on Stripe');
  assert.equal((await ada.order({ linda: 1 })).status, 409, 'closed');
});

test('refunds wait out a bank outage, then go once', async () => {
  const ada = await withCard('Ada');
  await ada.order({ ben: 1 }); await next(desk, 2);
  await desk.ok('desk/bank', { down: true });
  await ada.ok('money-back', { line: (await alertOf(ada)).id });
  assert.equal((await desk.ok('desk')).audit.waiting, 1);
  assert.equal((await ada.ok('track')).orders[0].back[0].done, false);
  const failed = await ada.order({ linda: 1 });
  assert.equal(failed.status, 'failed'); assert.equal(failed.undoing, true);
  await desk.ok('desk/bank', { down: false });
  const A = row(await books(), 'Ada');
  assert.deepEqual([A.charged, A.back, A.plates], [1700, 1700, 0]);
});

test('nobody reaches the minimum: the night moves, plates move with it, one tap takes the money back', async () => {
  await desk.ok('desk/start', { scene: 'quiet' });
  const ada = await withCard('Ada'), { order } = await ada.order({ linda: 1, ben: 1 });
  const r = await next(desk);
  assert.equal(r.night, '2027-07-04'); assert.equal(r.moved, '2027-06-06');
  const t = await ada.ok('track');
  assert.equal(t.orders[0].canTakeBack, true); assert.equal(t.orders[0].lines.length, 2);
  await books();
  await Promise.all([ada.raw('money-back-moved', { order }), ada.raw('money-back-moved', { order })]);
  const A = row(await books(), 'Ada');
  assert.deepEqual([A.charged, A.back, A.plates], [3200, 3200, 0]);
  assert.equal((await ada.order({ linda: 1 })).status, 'paid', 'can order for the new night');
  assert.equal((await ada.ok('track')).orders.find(o => o.lines.length).canTakeBack, false, 'a plate bought for the new night isn’t a moved plate');
});

test('a cook who is on drops out: alerts before the cutoff, straight refunds after', async () => {
  const ada = await withCard('Ada'), linda = await as('Linda'), ellen = await as('Ellen');
  await ada.order({ linda: 1, ellen: 1 }); await next(desk);
  await linda.ok('kitchen/drop', {});
  assert.equal((await alertOf(ada)).cook, 'Linda');
  await ada.ok('swap', { line: (await alertOf(ada)).id, cook: 'russ' });
  await until(desk, '2027-06-05', 9);
  await ellen.ok('kitchen/drop', {});
  const A = row(await books(), 'Ada');
  assert.deepEqual([A.charged - A.back, A.plates], [1400, 1400]);
});

test('a short cook can cook anyway; silence lets the orders move', async () => {
  const ben = await as('Ben'), nora = await as('Nora');
  await next(desk);
  assert.equal((await ben.ok('kitchen')).menu.status, 'short');
  await ben.ok('kitchen/choose', { cook: true });
  await next(desk);
  assert.equal((await ben.ok('kitchen')).menu.status, 'on');
  assert.equal((await nora.ok('kitchen')).menu.status, 'off');
});

test('cutoff during a swap: nobody loses a plate or a dollar', async () => {
  const ada = await withCard('Ada');
  await ada.order({ ben: 1 }); await next(desk, 2);
  const line = (await alertOf(ada)).id;
  const menu = dish(await ada.ok('town'), 'ellen').menu;
  await Promise.all([ada.raw('swap', { line, cook: 'ellen', menu }), until(desk, '2027-06-04', 21)]);
  const A = row(await books(), 'Ada');
  assert.ok([0, 1800].includes(A.plates)); assert.equal(A.charged - A.back, A.plates);
});

test('a payment that finishes after dinner is over goes back', async () => {
  const ada = await withCard('Ada');
  const [r] = await Promise.all([ada.order({ linda: 1, ellen: 1, russ: 1 }), new Promise(ok => setTimeout(ok, 60)).then(() => until(desk, '2027-06-07', 9))]);
  assert.ok(['paid', 409].includes(r.status), String(r.status));
  const a = row(await books(), 'Ada');
  assert.deepEqual([a?.plates ?? 0, (a?.charged ?? 0) - (a?.back ?? 0)], [0, 0]);
});

test('a screen drawn for one person can’t spend another’s money or change their address', async () => {
  const paige = await withCard('Paige'), { town } = await paige.ok('town'), ada = (await (await as('Ada')).ok('town')).town.me.id, old = { 'x-who': String(ada) };
  const order = { key: crypto.randomUUID(), night: town.night.date, way: 'bike', slot: '6:00', address: town.me.address, card: town.me.card, total: 1500, items: [{ cook: 'linda', menu: dish({ town }, 'linda').menu, style: 'classic', qty: 1 }] };
  const before = row(await books(), 'Paige').charged;
  for (const [path, body] of [['me', { address: '100 Sample Street' }], ['order', order], ['sign-up', {}]]) {
    const r = await paige.raw(path, body, old);
    assert.equal(r.status, 409); assert.match(r.error, /signed in as Paige now/);
  }
  assert.equal(row(await books(), 'Paige').charged, before);
  assert.equal((await paige.ok('town')).town.me.address, town.me.address);
  assert.equal((await paige.raw('order', order, { 'x-who': String(town.me.id) })).status, 'paid');
});

test('a restart in the middle of paying leaves nobody charged for nothing', async () => {
  // Cut off at different moments: while holding, between holds, while taking, just after.
  const ends = await Promise.all([20, 60, 105, 150, 230].map(async (ms, i) => {
    const port = 8141 + i, one = await start(port), ada = await one.person().be('Ada');
    await ada.ok('me', { card: 'pm_card_visa' });
    const paying = ada.order({ linda: 1, ellen: 1 }).catch(() => 'cut off');
    await new Promise(r => setTimeout(r, ms));
    await one.stop(true); await paying;
    const again = await start(port, { GRUBONIA_DATA: one.data });
    try {
      const { audit } = await again.desk.ok('desk');
      assert.ok(audit.ok, JSON.stringify(audit));
      const back = again.person(); back.cookie = ada.cookie;
      const plates = (await back.ok('track')).orders.flatMap(o => o.lines).reduce((a, l) => a + l.price, 0), A = row(audit, 'Ada');
      assert.equal((A?.charged ?? 0) - (A?.back ?? 0), plates);
      return A ? `${plates ? 'kept' : 'undone'} (charged ${A.charged}, back ${A.back})` : 'never sent';
    } finally { await again.stop(); }
  }));
  console.log('# cut off mid-payment:', ends.join(' | '));
  assert.ok(ends.some(e => e.startsWith('undone')), 'at least one cut landed mid-payment');
});
