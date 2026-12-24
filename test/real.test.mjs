import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { start } from './help.mjs';

let app;
before(async () => { app = await start(8181, { REAL: '1', PRIVATE: '' }); });
after(() => app.stop());
const join = async (email, more = {}) => { const p = app.person(), { practice } = await p.ok('code', { email }); return Object.assign(p, { in: await p.ok('sign-in', { email, code: practice, ...more }) }); };

test('nobody is there until someone real is, and there’s no test desk', async () => {
  const { town } = await app.person().ok('town');
  assert.deepEqual([town.real, town.places, town.dishes, town.me], [true, [], [], null]);
  for (const path of ['desk', 'desk/start', 'desk/be']) assert.equal((await app.person().raw(path, path === 'desk' ? undefined : { user: 1, scene: 'selling' })).status, 404, path);
});

test('nothing can be ordered, paid, opened or signed up for with a password', async () => {
  const walt = await join('walt@example.com', { dish: 'Chicken and dumplings', name: 'Walt Emery' });
  for (const path of ['order', 'swap', 'money-back', 'money-back-moved', 'me', 'sign-up', 'kitchen/open', 'kitchen/bank', 'kitchen/numbers', 'kitchen/pack', 'kitchen/spent', 'ride/take', 'ride/missed'])
    for (const who of [walt, app.person()]) assert.equal((await who.raw(path, { key: 'abcdefgh', name: 'X', phone: '970-555-0100', password: 'sample-dinner' })).status, 403, path);
  for (const path of ['track', 'ride']) assert.equal((await walt.raw(path)).status, 403, path);
});

test('a code works once, for its own email, and five wrong tries end it', async () => {
  const p = app.person(), email = 'june@example.com', { practice } = await p.ok('code', { email });
  assert.match(practice, /^\d{6}$/);
  assert.equal((await p.raw('code', { email })).status, 429, 'not another straight away');
  assert.equal((await p.raw('sign-in', { email: 'other@example.com', code: practice })).status, 400);
  await p.ok('sign-in', { email, code: practice });
  assert.equal((await app.person().raw('sign-in', { email, code: practice })).status, 400, 'used up');
  const theo = 'theo@example.com', code = (await p.ok('code', { email: theo })).practice, wrong = code === '000000' ? '111111' : '000000';
  for (let i = 0; i < 5; i++) assert.equal((await app.person().raw('sign-in', { email: theo, code: wrong })).status, 400);
  assert.equal((await app.person().raw('sign-in', { email: theo, code })).status, 400, 'even the right one now');
  for (const bad of ['', 'nope', 'a@b', 'a b@example.com', 'a@example.com\nbcc:x@example.com']) assert.equal((await p.raw('code', { email: bad })).status, 400, bad);
});

test('strangers see a first name and a dish, and nothing else', async () => {
  const r = await app.person().ok('town');
  assert.deepEqual(r.town.places, [{ cook: 'Walt', dish: 'Chicken and dumplings', mine: false }]);
  assert.ok(!/Emery|@/.test(JSON.stringify(r)));
});

test('a cook gets their papers done with a real number, and the label has what they chose', async () => {
  const cora = await join('cora@example.com', { dish: 'Pot pie', name: 'Cora Lund' });
  await cora.ok('kitchen/dish', { dish: 'Pot pie', price: 14, get: 'One pie', ing: 'Flour (wheat), butter (milk), chicken', has: 'Contains wheat and milk', meat: true });
  const today = (await cora.ok('kitchen')).today;
  await cora.ok('kitchen/class', { day: today, covers: true }); await cora.ok('kitchen/applied', {}); await cora.ok('kitchen/meat', {});
  assert.equal((await cora.raw('kitchen/number', { number: 'SAMPLE-1', day: today, contact: '970-527-1234' })).status, 400, 'no made-up numbers here');
  assert.equal((await cora.raw('kitchen/number', { number: 'CF-1', day: today })).status, 400, 'a label needs a phone or an email');
  await cora.ok('kitchen/number', { number: 'CF-1', day: today, contact: 'cora@example.com' });
  assert.deepEqual((await cora.ok('kitchen')).missing, ['bank']);
  const [l] = (await cora.ok('labels/cora')).labels;
  assert.deepEqual([l.full, l.number, l.phone, l.county], ['Cora Lund', 'CF-1', 'cora@example.com', 'Delta']);
  assert.equal((await app.person().raw('labels/cora')).status, 401);
  assert.equal((await (await join('nosy@example.com')).raw('labels/cora')).status, 403);
});

test('five places, no more, and leaving gives one back and forgets them', async () => {
  const more = []; for (const n of ['Abe', 'Dot', 'Kip']) more.push(await join(`${n}@Example.com`, { dish: n + ' stew', name: n + ' Field' }));
  const late = await join('late@example.com', { dish: 'Chili', name: 'Late Comer' });
  assert.equal(late.in.full, true); assert.equal(late.in.town.me.cook, null); assert.equal(late.in.town.places.length, 5);
  assert.equal((await late.ok('place', { dish: 'Chili', name: 'Late Comer' })).full, true);
  const dot = more[1], twin = await dot.ok('town'); assert.equal(twin.town.me.email, 'dot@example.com');
  await dot.ok('leave', {});
  assert.equal((await dot.ok('town')).town.me, null); assert.ok(!(await late.ok('town')).town.places.some(p => p.cook === 'Dot'));
  const r = await late.ok('place', { dish: 'Chili', name: 'Late Comer' }); assert.equal(r.full, false); assert.equal(r.town.me.cook.cook, 'Late');
  assert.equal((await late.ok('place', { dish: 'Second dish', name: 'Late Comer' })).town.places.filter(p => p.mine).length, 1, 'one each');
});

test('signing out ends the session itself, not just the cookie', async () => {
  const p = await join('out@example.com'), cookie = p.cookie;
  await p.ok('sign-out', {}); p.cookie = cookie;
  assert.equal((await p.ok('town')).town.me, null);
});
