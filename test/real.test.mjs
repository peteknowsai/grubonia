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

test('a stranger signing out does nothing, so it can’t hold anyone else up', async () => {
  await fault({ signOut: 'lose' });
  await Object.assign(app.person(), { cookie: 'grubonia=' + 'a'.repeat(64) }).ok('sign-out', {});
  await fault({ signOut: 'off' });
});

const fault = f => fetch('http://127.0.0.1:28181/api/mutation', { method: 'POST', body: JSON.stringify({ fault: f }) });
const soon = () => new Promise(ok => setTimeout(ok, 300));

test('a slow or lost answer while leaving never touches anyone else, and never brings them back', async () => {
  const cooks = async () => (await app.person().ok('town')).town.places.map(p => p.cook);
  const kip = await join('kip@example.com'), twin = Object.assign(app.person(), { cookie: kip.cookie });
  await fault({ forget: 'hold' });
  const slow = kip.raw('leave', {}); await soon();
  assert.ok(!(await cooks()).includes('Kip'), 'the place is free straight away');
  await twin.raw('leave', {});
  await join('ida@example.com', { dish: 'Bean pie', name: 'Ida Moss' });
  await fault({ forget: 'send' }); await slow;
  assert.ok((await cooks()).includes('Ida'), 'the next person, who got the same number, is still here');

  // A question left open in one tab can't be answered as the next person, even one with the same row.
  const amy = await join('amy@example.com'), was = amy.in.town.me.id; await amy.ok('leave', {});
  const beth = await join('beth@example.com');
  assert.equal((await beth.raw('leave', {}, { 'x-who': was })).status, 409);
  assert.equal((await beth.ok('town')).town.me.email, 'beth@example.com');
  assert.equal((await beth.raw('leave', {}, { 'x-who': beth.in.town.me.id })).status, 200);

  const abe = await join('abe@example.com');
  await fault({ forget: 'lose' });
  assert.equal((await abe.raw('leave', {})).status, 409);
  assert.ok(!(await cooks()).includes('Abe')); assert.equal((await abe.ok('town')).town.me, null);
  const again = await join('abe@example.com', { dish: 'Abe stew', name: 'Abe Field' });
  assert.equal((await cooks()).filter(c => c === 'Abe').length, 1); await again.ok('leave', {});

  // The minute's memory starts at the first look, so this one asks Convex.
  const out = await join('slow@example.com'); await fault({ who: 'hold' });
  const look = out.raw('town'), cookie = out.cookie; await soon();
  await fault({ who: undefined }); await Object.assign(app.person(), { cookie }).raw('sign-out', {});
  await fault({ who: 'send' }); assert.equal((await look).town.me, null);
  out.cookie = cookie; assert.equal((await out.ok('town')).town.me, null, 'signed out stays signed out');
});

test('nobody can use up someone else’s tries, or use us to flood people with codes', async () => {
  const email = 'fern@example.com', { practice } = await app.person().ok('code', { email });
  for (let i = 0; i < 12; i++) assert.equal((await app.person().raw('sign-in', { email, code: '12' })).status, 400);
  await app.person().ok('sign-in', { email, code: practice });
  assert.equal((await app.person().raw('labels/cora/more')).status, 403);
  const early = (await app.person().ok('code', { email: 'early@example.com' })).practice;
  // Every one from somewhere new, so only the limit on everyone together can stop it.
  const all = await Promise.all(Array.from({ length: 70 }, (_, i) => app.person().raw('code', { email: `f${i}@example.com` }, { 'cf-connecting-ip': `10.0.0.${i}` })));
  assert.ok(all.filter(r => r.status === 200).length < 60, 'all at once doesn’t get round it');
  assert.equal(all.find(r => r.status !== 200).error, 'Too many tries. Wait an hour.');
  await new Promise(ok => setTimeout(ok, 30_500)); // past the wait between codes
  assert.equal((await app.person().raw('code', { email: 'early@example.com' })).status, 429);
  await app.person().ok('sign-in', { email: 'early@example.com', code: early });
  // One home's IPv6 addresses count together.
  let last; for (let i = 0; i <= 60; i++) last = await app.person().raw('sign-in', { email, code: '1' }, { 'cf-connecting-ip': `2001:db8:0:1::${i.toString(16)}` });
  assert.equal(last.error, 'Too many tries. Wait ten minutes.');
  assert.equal((await app.person().raw('sign-in', { email, code: '1' }, { 'cf-connecting-ip': '2001:db8:0:2::1' })).status, 400);
});
