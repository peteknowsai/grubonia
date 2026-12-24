// Walks the real screens in Chrome as neighbors, cooks and the rider. Run with: npm run walk [folder for pictures]
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { next, start, until } from './help.mjs';

const out = process.argv[2] || '/tmp/grubonia-walk'; mkdirSync(out, { recursive: true });
const chrome = await chromium.launch({ channel: 'chrome' }), problems = [];
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, DESK = { viewport: { width: 1280, height: 900 } };

async function browser(app, size) {
  const c = await chrome.newContext({ ...size, extraHTTPHeaders: app.pass, baseURL: app.site, permissions: ['clipboard-read', 'clipboard-write'] }), p = await c.newPage(); (app.open ??= []).push(c);
  p.setDefaultTimeout(8000);
  p.on('pageerror', e => problems.push(`${p.url()} ${e.message}`)).on('console', m => m.type() === 'error' && !/status of (4\d\d)/.test(m.text()) && problems.push(`${p.url()} ${m.text()}`));
  p.on('request', r => { if (!r.url().startsWith(app.site) && !r.url().startsWith('blob:')) problems.push('left this Mac: ' + r.url()); });
  p.be = async (name, to) => { const d = await app.desk.ok('desk'), u = d.people.find(x => x.name.startsWith(name)); await p.goto('/desk'); await p.click(`[data-do=be][data-user="${u.id}"]`); await p.waitForURL(u => !u.pathname.startsWith('/desk')); if (to) await p.goto(to); };
  p.snap = async id => {
    await p.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map(i => i.decode().catch(() => {}))); });
    const wide = await p.evaluate(() => [document.documentElement.scrollWidth > innerWidth && 'page', ...[...document.querySelectorAll('#view :is(h1,h2,h3,p,button,a,span,b,input,label)')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1) && !e.closest('.table,.road,.scroll'); }).map(e => e.outerHTML.slice(0, 60))].filter(Boolean));
    if (wide.length) problems.push(`${id} is wider than the screen: ${wide.slice(0, 3)}`);
    const { w, h } = await p.evaluate(() => ({ w: innerWidth, h: document.documentElement.scrollHeight })), was = p.viewportSize();
    // A tall window keeps the fixed button at the foot of the page, instead of across the middle of the picture.
    await p.setViewportSize({ width: w, height: Math.max(was.height, h) }); await p.waitForTimeout(80);
    await p.screenshot({ path: `${out}/${id}.png` }); await p.setViewportSize(was);
  };
  p.see = async words => { await p.locator('#view').getByText(words).first().waitFor(); };
  return p;
}
async function touchDrag(p, from, to) {
  const a = await p.locator(from).boundingBox(), b = await p.locator(to).boundingBox(), cdp = await p.context().newCDPSession(p);
  const s = { x: a.x + a.width / 2, y: a.y + a.height / 2 }, e = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [s] });
  for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: s.x + (e.x - s.x) * i / 8, y: s.y + (e.y - s.y) * i / 8 }] }); if (i === 6) await p.snapDrag?.(); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

const WALKS = {
  async 'a neighbor on a phone'(app) {
    const p = await browser(app, PHONE);
    await p.goto('/'); await p.see('A taste of your town.'); await p.snap('01-home-390');
    await p.tap('.nextstep'); await p.see('Cooks go live at 20 plates.');
    await p.goto('/plate'); await p.see('Drag dinner here'); await p.snap('02-plate-empty-390');
    await p.goto('/dish/nora'); await p.getByRole('button', { name: 'Vegan' }).tap(); await p.see('Contains soy.'); await p.snap('03-dish-vegan-390');
    await p.goto('/dish/ben'); await p.snap('04-dish-390'); await p.getByRole('button', { name: 'Add, $17' }).tap(); await p.waitForURL('**/plate');
    p.snapDrag = async () => { assert.ok(await p.locator('.ghost').isVisible()); await p.screenshot({ path: `${out}/05-dragging-390.png` }); };
    await touchDrag(p, '[data-drag=linda]', '#plate'); await p.see('Pay $32'); await p.snap('06-plate-390');
    p.snapDrag = null; await touchDrag(p, '[data-drag=ellen]', '.item >> nth=0'); await p.waitForTimeout(500); await p.see('Pay $32'); // dropped off the plate: not added
    await p.tap('[data-do=pay]'); await p.see('Where’s dinner going?');
    await p.fill('[name=name]', 'Vera Sample'); await p.fill('[name=address]', '140 Sample Street'); await p.fill('[name=phone]', '303-222-0150'); await p.fill('[name=password]', 'sample-dinner');
    await p.tap('.dock button'); await p.locator('.oops').getByText('Use a made-up 555-01 number').waitFor(); assert.equal(await p.inputValue('[name=address]'), '140 Sample Street', 'the form keeps what was typed');
    await p.fill('[name=phone]', '303-555-0150'); await p.getByText('Second cook fails').tap(); await p.snap('07-pay-390');
    await p.tap('.dock button'); await p.see('You weren’t charged.'); await p.snap('08-card-failed-390');
    await p.getByText('Works, 4242').tap(); await p.dblclick('.dock button'); await p.see('You’re in!'); await p.snap('09-in-390');
    assert.equal((await app.desk.ok('desk')).audit.neighbors.find(n => n.name === 'Vera Sample').charged, 3200);
    await next(app.desk); await p.see('deciding now.'); // the page catches up by itself
    await p.snap('10-one-week-390');
    await next(app.desk); await p.see('Ben’s not cooking this month.'); await p.snap('11-alert-390');
    await p.goto('/'); await p.see('Ben’s not cooking. You choose.'); await p.tap('.dock a');
    await p.tap('.swap [data-cook=ellen]'); await p.see('Gyros it is. $1 more, paid to Ellen.'); await p.snap('12-swapped-390');
    await until(app.desk, '2027-06-04', 21); await p.see('Orders are closed.'); await p.snap('13-closed-390');
    await p.goto('/plate'); await p.see('Orders are closed.'); await p.snap('14-plate-closed-390');
    await p.goto('/nope'); await p.see('Nothing on this plate.'); await p.snap('15-lost-390');
  },

  async 'a new cook gets legal and opens'(app) {
    const p = await browser(app, PHONE);
    await p.goto('/cooks'); await p.fill('[name=dish]', 'Peach <b>cobbler</b>'); await p.fill('[name=name]', 'Opal Sample'); await p.getByRole('button', { name: 'Cook if you sell: fewer' }).tap(); await p.snap('20-cooks-390');
    await p.getByText('See Linda’s kitchen').tap(); await p.see('All set to sell.'); await p.snap('21-tour-papers-390'); await p.goBack(); await p.see('What do people'); assert.equal(await p.inputValue('[name=dish]'), 'Peach <b>cobbler</b>');
    await p.tap('.dock button'); await p.see('Where do you cook'); await p.fill('[name=address]', '77 Sample Lane'); await p.fill('[name=phone]', '720-555-0177'); await p.fill('[name=password]', 'sample-dinner'); await p.snap('22-cooks-you-390');
    await p.tap('.dock button'); await p.see('Let’s get you set.'); assert.equal(await p.locator('#view b b').count(), 0, 'typed HTML stays text'); await p.snap('23-papers-start-390');
    await p.fill('[name=dish]', 'Peach cobbler'); await p.fill('[name=price]', '12'); await p.fill('[name=get]', 'One big square'); await p.fill('[name=ing]', 'Peaches, flour (wheat), butter (milk), bacon, sugar, salt'); await p.fill('[name=has]', 'Contains wheat and milk'); await p.getByText('It has meat').tap(); await p.getByRole('button', { name: 'Save' }).tap();
    await p.getByText('It covered time and temperature').waitFor(); await p.fill('[data-paper=class] [name=day]', '2027-05-02'); await p.getByText('It covered time and temperature').tap(); await p.snap('24-papers-class-390'); await p.locator('[data-paper=class]').getByRole('button', { name: 'Save' }).tap();
    await p.getByRole('button', { name: 'I’ve sent it in' }).tap(); await p.see('Sent in. Add your number when it comes.');
    assert.equal(await p.locator('.label').count(), 0, 'no label before the number');
    await p.locator('[data-paper=meat] summary').tap(); await p.getByRole('button', { name: 'Yes, it does' }).tap(); await p.waitForFunction(() => document.querySelector('[data-paper=meat] .tick'));
    await p.locator('[data-paper=bank] summary').tap(); await p.getByRole('button', { name: 'Connect my bank' }).tap(); await p.see('Waiting on Colorado.'); await p.snap('25-papers-waiting-390'); assert.equal(await p.locator('[data-do=open]').count(), 0);
    await p.fill('[name=number]', 'SAMPLE-0777'); await p.locator('[data-paper=number]').getByRole('button', { name: 'Save' }).tap(); await p.see('All set to sell.'); await p.snap('26-papers-done-390');
    await p.tap('[data-do=open]'); await p.see('18 short.'); await p.snap('27-sell-new-390');
    await p.tap('[data-share]'); await p.see('Copied, ready to paste'); assert.match(await p.evaluate(() => navigator.clipboard.readText()), /^I’m making Peach cobbler on Sunday, June 6\. \$12\./);
    await p.goto('/'); await p.see('Peach cobbler'); await p.snap('28-home-new-cook-390');
  },

  async 'cooks and the rider through the weekend'(app) {
    const p = await browser(app, PHONE), r = await browser(app, PHONE);
    await next(app.desk); await p.be('Nora', '/kitchen/sell'); await p.see('1 short.'); await p.snap('30-sell-short-390'); await p.getByRole('button', { name: 'Cook anyway' }).tap(); await p.see('You’re cooking!');
    await p.be('Ben', '/kitchen/sell'); await p.getByRole('button', { name: 'Let them swap' }).tap(); await p.see('Not this month.'); await p.snap('31-sell-not-this-month-390');
    await p.be('Linda', '/kitchen/sell'); await p.snap('32-sell-on-390'); await p.goto('/kitchen/pack'); await p.see('26 plates so far.');
    await r.be('Remy'); await r.see('Ride Sunday'); await r.snap('33-ride-offer-390'); await r.getByRole('button', { name: 'I’ll ride' }).tap(); await r.see('You’re riding.');
    await until(app.desk, '2027-06-05', 9);
    const n = await browser(app, PHONE); await n.be('Ben', '/kitchen/pack'); await n.see('Not this month.'); await n.snap('34b-not-this-month-390');
    await p.goto('/kitchen/pack'); await p.see('You pack them Sunday, June 6.'); await p.snap('34-before-packing-390');
    await r.goto('/ride'); await r.see('Kitchens'); await r.snap('35-ride-saturday-390'); await r.getByText('26 labels').tap(); await r.see('26 boxes'); assert.equal(await r.locator('.sheet .label').count(), 26); await r.snap('36-labels-390');
    await r.pdf({ path: `${out}/labels-linda.pdf`, format: 'Letter' }).catch(() => {});
    await until(app.desk, '2027-06-06', 14); await p.reload(); await p.see(/box(es)? to go\.$/); await p.see('26 boxes to go.'); await p.see('Keep hot food at 135°F or hotter, and cold food at 41°F or colder.');
    // Two quick ticks while the first is still saving: both stick.
    await p.route('**/api/kitchen/pack', async r => { await new Promise(ok => setTimeout(ok, 400)); await r.continue(); });
    await p.evaluate(() => [...document.querySelectorAll('[data-do=pack]')].slice(0, 2).forEach(b => b.click()));
    await p.waitForTimeout(1500); await p.unroute('**/api/kitchen/pack'); await p.reload(); await p.see(/box(es)? to go\.$/); assert.equal(await p.locator('[data-do=pack]:checked').count(), 2);
    // Two more quick taps, and the first one goes wrong. How many reached the server?
    const wrongFirst = async answer => { let sent = 0; await p.route('**/api/kitchen/pack', async r => { if (sent++) return r.continue(); await new Promise(ok => setTimeout(ok, 200)); await answer(r); }); await p.evaluate(() => [...document.querySelectorAll('[data-do=pack]:checked')].slice(0, 2).forEach(b => b.click())); await p.waitForTimeout(1200); await p.unroute('**/api/kitchen/pack'); return sent; };
    const refuse = (status, error) => r => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ error }) });
    assert.equal(await wrongFirst(refuse(409, 'That one didn’t save.')), 2); await p.see('That one didn’t save.'); assert.equal(await p.locator('[data-do=pack]:checked').count(), 1);
    await p.locator('[data-do=pack]:not(:checked)').first().tap(); await p.waitForFunction(() => document.querySelectorAll('[data-do=pack]:checked').length === 2 && !document.querySelector('.oops'));
    // Two quick ticks, then a scroll while they save: the page stays where they put it.
    await p.route('**/api/kitchen/pack', async r => { await new Promise(ok => setTimeout(ok, 300)); await r.continue(); });
    const twice = async () => { await p.evaluate(() => { scrollTo(0, 0); const b = document.querySelectorAll('[data-do=pack]'); b[0].focus(); b[0].click(); b[1].focus(); b[1].click(); scrollTo(0, 1e6); }); await p.waitForTimeout(1100); };
    await twice(); assert.ok(await p.evaluate(() => scrollY + innerHeight > document.documentElement.scrollHeight - 120), 'still at the foot'); await twice(); await p.unroute('**/api/kitchen/pack'); assert.equal(await p.locator('[data-do=pack]:checked').count(), 2);
    // A tick made while another button is still saving isn't lost either.
    await p.goto('/kitchen/sell'); await p.route('**/api/kitchen/drop', async r => { await new Promise(ok => setTimeout(ok, 900)); await refuse(409, 'Not now.')(r); });
    await p.getByText('Can’t cook after all?').tap(); await p.locator('[data-do=drop]').tap(); await p.locator('.tabs a[href$=pack]').tap(); await p.see(/box(es)? to go\.$/); const saved = p.waitForResponse('**/api/kitchen/pack'); await p.locator('[data-do=pack]:not(:checked)').first().tap(); assert.equal((await saved).status(), 200);
    await p.unroute('**/api/kitchen/drop'); await p.reload(); await p.see(/box(es)? to go\.$/); assert.equal(await p.locator('[data-do=pack]:checked').count(), 3); await p.locator('[data-do=pack]:checked').last().tap(); await p.waitForFunction(() => document.querySelectorAll('[data-do=pack]:checked').length === 2 && !document.querySelector('.oops'));
    await p.goto('/kitchen/pack'); await p.see(/box(es)? to go\.$/);
    // A tap fails after they've moved on: even the home page says so.
    await p.route('**/api/kitchen/pack', async r => { await new Promise(ok => setTimeout(ok, 700)); await refuse(409, 'That one didn’t save.')(r); });
    await p.locator('[data-do=pack]:checked').first().tap(); const told = p.waitForEvent('dialog'); await p.locator('header a, .head a, a[href="/"]').first().tap(); const d = await told; assert.equal(d.message(), 'Your last tap didn’t save. That one didn’t save.'); assert.equal(new URL(p.url()).pathname, '/'); await d.accept(); await p.unroute('**/api/kitchen/pack'); await p.goto('/kitchen/pack'); await p.see(/box(es)? to go\.$/);
    assert.equal(await wrongFirst(refuse(401, 'Sign in first.')), 1); assert.equal(new URL(p.url()).pathname, '/sign-in');
    const people = (await app.desk.ok('desk')).people, be = name => p.request.post('/api/desk/be', { headers: { origin: app.site }, data: { user: people.find(u => u.name.startsWith(name)).id } });
    await p.goto('/kitchen/pack'); await p.see(/box(es)? to go\.$/); assert.equal(await wrongFirst(async r => { await be('Ellen'); await r.continue(); }), 1, 'nothing is sent as the next person');
    await p.be('Linda', '/kitchen/pack'); await p.see(/box(es)? to go\.$/); assert.equal(await p.locator('[data-do=pack]:checked').count(), 2);
    await p.snap('39-pack-390'); await p.setViewportSize({ width: 1440, height: 900 }); await p.snap('39-pack-1440'); await p.setViewportSize(PHONE.viewport);
    for (const box of await p.locator('[data-do=pack]:not(:checked)').all().then(l => Promise.all(l.map(async b => p.locator(`[data-do=pack][data-line="${await b.getAttribute('data-line')}"]`))))) { await box.tap(); await p.waitForFunction(o => document.querySelector(`[data-do=pack][data-line="${o}"]`)?.checked, await box.getAttribute('data-line')); }
    await p.see('Boxes are ready.'); await p.snap('40-bags-390');
    await r.goto('/ride'); await r.getByRole('button', { name: /^Got .* from Linda/ }).tap(); await r.waitForTimeout(400); await r.snap('41-ride-out-390');
    while (await p.locator('[data-do=handed]:not([data-undo])').count()) { const n = await p.locator('[data-do=handed]:not([data-undo])').count(); await p.locator('[data-do=handed]:not([data-undo])').first().tap(); await p.waitForFunction(n => document.querySelectorAll('[data-do=handed]:not([data-undo])').length < n, n); }
    const one = r.locator('[data-do=done]:not([data-undo])'); if (await one.count()) { const n = await one.count(); await one.first().tap(); await r.waitForFunction(n => document.querySelectorAll('[data-do=done]:not([data-undo])').length < n, n); }
    await until(app.desk, '2027-06-06', 20, 30); await r.reload(); await r.see('Aim for'); await r.snap('41b-ride-past-goal-390'); // past the goal, nothing's blocked
    const last = await one.count(); assert.ok(last);
    const gave = r.locator('[data-do=missed]'), had = await gave.count(); let asks; assert.ok(had);
    r.once('dialog', d => { asks = d.message(); d.dismiss(); }); await gave.last().tap(); await r.waitForTimeout(300); assert.equal(await gave.count(), had); assert.equal(asks, 'Give Otis the money back for 2 × tamales?');
    // Undo moves a stop back up the list, and the keyboard's button stays in sight.
    await r.setViewportSize({ width: 390, height: 400 }); const back = r.locator('[data-undo]').last(); await back.focus(); const stop = await back.getAttribute('data-order'); await r.keyboard.press('Enter'); await r.waitForFunction(o => document.activeElement.matches(`[data-do=done][data-order="${o}"]:not([data-undo])`), stop); await r.waitForTimeout(200);
    assert.ok(await r.evaluate(() => { const b = document.activeElement.getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight; }), 'in sight'); await r.keyboard.press('Enter'); await r.waitForFunction(o => document.querySelector(`[data-undo][data-order="${o}"]`), stop); await r.setViewportSize(PHONE.viewport);
    // Money back pressed while a hand-over is still saving: both happen.
    await r.route('**/api/ride/done', async q => { await new Promise(ok => setTimeout(ok, 400)); await q.continue(); });
    r.once('dialog', d => d.accept()); await r.evaluate(() => { document.querySelector('[data-do=done]:not([data-undo])').click(); [...document.querySelectorAll('[data-do=missed]')].at(-1).click(); });
    await r.waitForFunction(n => document.querySelectorAll('[data-do=missed]').length === n - 2, had); await r.unroute('**/api/ride/done');
    await p.goto('/kitchen/earned'); await p.fill('[name=dollars]', '104'); await p.getByRole('button', { name: 'Save' }).tap(); await p.see('You kept'); await p.snap('42-earned-390');
    await until(app.desk, '2027-06-07', 9); await p.goto('/kitchen/earned'); await p.getByRole('button', { name: 'Cook again July 4' }).tap(); await p.see('20 short.');
    await p.goto('/desk'); await p.see('Every dollar adds up.');
  },

  async 'a desktop, by mouse and by keyboard'(app) {
    const p = await browser(app, DESK);
    await p.goto('/'); await p.snap('50-home-1280');
    await p.goto('/plate'); await p.dragAndDrop('[data-drag=russ]', '#plate', { steps: 8 }).catch(async () => {}); 
    if (!await p.getByText('Pay $14').count()) { const a = await p.locator('[data-drag=russ]').boundingBox(), b = await p.locator('#plate').boundingBox(); await p.mouse.move(a.x + 20, a.y + 20); await p.mouse.down(); await p.mouse.move(b.x + 150, b.y + 150, { steps: 8 }); await p.mouse.up(); }
    await p.see('Pay $14'); await p.snap('51-plate-1280');
    // From here on, only the keyboard.
    const tabTo = async words => { for (let i = 0; i < 60; i++) { await p.keyboard.press('Tab'); if (await p.evaluate(w => { const e = document.activeElement; return (e.getAttribute('aria-label') || e.textContent || '').includes(w); }, words)) return; } throw new Error('can’t reach ' + words); };
    await tabTo('Add Colorado lamb gyros'); assert.notEqual(await p.evaluate(() => getComputedStyle(document.activeElement).outlineStyle), 'none'); await p.keyboard.press('Enter'); await p.see('Pay $32');
    await tabTo('Pick it up'); await p.keyboard.press('Space'); await tabTo('Pay $32'); await p.keyboard.press('Enter'); await p.see('Who’s picking up?');
    await p.keyboard.press('Tab');
    for (const words of ['Vic Sample', '150 Sample Street', '719-555-0151', 'sample-dinner']) { await p.evaluate(() => 0); await p.focus(`[name=${['name', 'address', 'phone', 'password'][['Vic Sample', '150 Sample Street', '719-555-0151', 'sample-dinner'].indexOf(words)]}]`); await p.keyboard.type(words); }
    await p.snap('52-pay-1280'); await p.keyboard.press('Enter'); await p.see('You’re in!'); await p.snap('53-in-1280');
    await p.be('Linda', '/kitchen/sell'); await p.snap('54-sell-1280'); await p.goto('/desk'); await p.see('Every dollar adds up.'); await p.snap('55-desk-1280');
    await p.emulateMedia({ colorScheme: 'dark' }); await p.goto('/'); await p.snap('56-home-dark-1280');
  },

  async 'a slow month, a sold-out dish and signing in'(app) {
    const p = await browser(app, PHONE), d = app.desk;
    const buyer = await app.person().be('Ada'); await buyer.ok('me', { card: 'pm_card_visa' }); await buyer.order({ russ: 6 });
    await p.goto('/dish/russ'); await p.see('Sold out'); await p.snap('60-sold-out-390');
    await p.goto('/track'); await p.see('Good to see you.'); await p.fill('[name=phone]', '970-555-0100'); await p.fill('[name=password]', 'not-the-one'); await p.tap('.dock button'); await p.see('don’t match'); await p.snap('61-sign-in-390');
    await p.fill('[name=password]', 'sample-dinner'); await p.tap('.dock button'); await p.see('You’re in!');
    await d.ok('desk/start', { scene: 'quiet' }); await p.be('Paige', '/track'); await p.see('You’re in!'); await next(d); await p.see('Dinner moved to July 4.'); await p.snap('62-moved-390');
    await p.getByRole('button', { name: 'Money back' }).tap(); await p.see('Your money’s back.'); await p.snap('63-money-back-390');
    await p.be('Linda', '/kitchen/sell'); await p.see('Dinner moved to July 4.'); await p.snap('64-sell-moved-390');
    await d.ok('desk/start', { scene: 'papers' }); await p.goto('/'); await p.see('menu is open for cooks.'); await p.snap('65-home-empty-390');
  },

  async 'things that change while a page is open'(app) {
    const p = await browser(app, PHONE), q = await p.context().newPage(), ben = await app.person().be('Ben');
    // Ben changes his dish while Ada is on the pay page. She isn't charged, and can add the new one.
    await p.be('Ada', '/dish/ben'); await p.locator('[data-do=add]').tap(); await p.see('Pay $17').catch(() => {}); await p.goto('/pay');
    await ben.ok('kitchen/drop', {}); await ben.ok('kitchen/dish', { dish: 'Shrimp bisque', price: 59, get: 'One bowl', ing: 'Shrimp, cream (milk)', has: 'Contains shellfish and milk', meat: false }); await ben.ok('kitchen/open', {});
    await p.locator('.dock .btn').tap(); await p.see('Ben changed the menu');
    assert.ok(!(await app.desk.ok('desk')).audit.neighbors.some(n => n.name === 'Ada Sample'), 'nothing charged');
    await p.goto('/dish/ben'); await p.locator('[data-do=add]').tap(); await p.locator('.dock .btn', { hasText: 'Pay $59' }).waitFor(); await p.reload(); await p.locator('.dock .btn', { hasText: 'Pay $59' }).waitFor();
    // A wrong date is pointed out in the right box.
    await p.be('Linda', '/kitchen/papers'); await p.locator('summary', { hasText: 'Colorado registration' }).tap(); await p.fill('[data-form=number] [name=day]', '2025-01-05'); await p.locator('[data-form=number] .btn', { hasText: 'Save' }).tap(); await p.see('runs out before dinner');
    assert.deepEqual(await p.evaluate(() => [document.activeElement.name, document.activeElement.closest('form').dataset.form, document.activeElement.getAttribute('aria-invalid')]), ['day', 'number', 'true']);
    // Somebody else signs in on another tab: the rider's addresses leave this one.
    await p.be('Remy', '/ride'); await p.getByRole('button', { name: 'I’ll ride' }).tap(); await until(app.desk, '2027-06-05', 9); await p.goto('/ride'); await p.see('101 Sample Street');
    await q.goto('/'); await q.getByRole('button', { name: /Sign out/ }).click(); await p.waitForFunction(() => !document.body.textContent.includes('Sample Street')); await p.see('Good to see you.');
  },
  async 'two tabs and a bad connection'(app) {
    const p = await browser(app, PHONE), q = await p.context().newPage(), ben = await app.person().be('Ben'); q.setDefaultTimeout(8000);
    const paid = async name => (await app.desk.ok('desk')).audit.neighbors.find(n => n.name.startsWith(name))?.charged ?? 0, press = () => p.locator('.dock .btn').tap();
    const nobody = async () => { for (const t of [p, q]) { const out = t.getByRole('button', { name: /Sign out/ }), signIn = t.getByRole('link', { name: 'Sign in' }); await t.goto('/'); await out.or(signIn).first().waitFor(); if (await out.count()) { await out.click(); await signIn.waitFor(); } } };
    // The answer to Pay is cut off after the money moved. It's found, not paid again.
    await p.be('Ada', '/dish/linda'); await p.locator('[data-do=add]').tap(); await p.goto('/pay');
    let cuts = 1;
    await p.route('**/api/order', async r => { const a = await r.fetch(); await (cuts-- > 0 ? r.fulfill({ response: a, body: '{"order":' }) : r.fulfill({ response: a })); });
    await press(); await p.see('You’re in!'); assert.equal(await paid('Ada'), 1500);
    // Cut off twice: it says so, and pressing Pay again finds it.
    await p.goto('/dish/linda'); await p.locator('[data-do=add]').tap(); await p.goto('/pay'); cuts = 2;
    await press(); await p.see('We lost the connection. Press Pay again.'); await press(); await p.see('You’re in!'); assert.equal(await paid('Ada'), 3000);
    // Cut off twice, then the plate changes: the first plate is explained and the new one isn't lost.
    await p.goto('/dish/linda'); await p.locator('[data-do=add]').tap(); await p.goto('/pay'); cuts = 2;
    await press(); await p.see('We lost the connection.'); await p.goto('/plate'); await p.locator('[data-do=count][data-n="-1"]').tap(); await p.locator('[data-do=plus][data-key=ellen]').tap();
    await press(); await p.see('Your last try went through after all'); assert.equal(await paid('Ada'), 4500);
    await press(); await p.see('You’re in!'); assert.equal(await paid('Ada'), 6300);
    await p.unroute('**/api/order');
    // Paige signs in elsewhere before Ada's answer comes back cut off. Asking again is still asking for Ada.
    const pat = (await app.desk.ok('desk')).people.find(u => u.name.startsWith('Paige')), had = await paid('Paige'), signIn = async u => { await q.goto('/sign-in'); await q.fill('[name=phone]', u.phone); await q.fill('[name=password]', 'sample-dinner'); await q.locator('.dock .btn').click(); await q.waitForURL(u => u.pathname === '/'); };
    await p.goto('/dish/linda'); await p.locator('[data-do=add]').tap(); await p.goto('/pay'); cuts = 1;
    await p.route('**/api/order', async r => { if (cuts-- > 0) { const a = await r.fetch(); await signIn(pat); await r.fulfill({ response: a, body: '{"order":' }); } else await r.continue(); });
    await press(); await p.waitForFunction(() => !document.body.textContent.includes('Paying…')); await p.waitForTimeout(500);
    assert.deepEqual([await paid('Ada'), await paid('Paige')], [7800, had]); await p.unroute('**/api/order'); await p.be('Ada', '/');
    // The other tab adds gyros while this one's refresh is slow. The button still says $15, so it can't charge $33.
    await p.goto('/dish/linda'); await p.locator('[data-do=add]').tap(); await p.goto('/pay'); await p.see('1 × Tamales');
    await p.route('**/api/town', async r => { await new Promise(ok => setTimeout(ok, 1500)); await r.continue().catch(() => {}); /* the page may have moved on */ });
    await q.goto('/dish/ellen'); await q.locator('[data-do=add]').click(); await q.waitForURL('**/plate'); await press().catch(() => {}); await p.see('Your plate changed in another tab.'); assert.equal(await paid('Ada'), 7800);
    await p.unroute('**/api/town'); for (const k of ['linda', 'ellen']) await p.locator(`[data-do=count][data-key=${k}][data-n="-1"]`).tap();
    // On the pay page, a dish swapped out and added again elsewhere sends you back to look.
    await p.goto('/dish/russ'); await p.locator('[data-do=add]').tap(); await p.goto('/pay'); await p.see('1 × Pupusas');
    await q.goto('/dish/nora'); await q.locator('[data-do=add]').click(); await p.see('Your plate changed in another tab.'); await p.see('Curry'); assert.equal(new URL(p.url()).pathname, '/plate');
    for (const k of ['russ', 'nora']) await p.locator(`[data-do=count][data-key=${k}][data-n="-1"]`).tap();
    // One of several orders goes all the way back: it's never called returned before it is, and it doesn't just vanish.
    await p.goto('/dish/ben'); await p.locator('[data-do=add]').tap(); await p.goto('/pay'); await press(); await p.see('You’re in!'); await ben.ok('kitchen/drop', {}); await app.desk.ok('desk/bank', { down: true });
    await p.goto('/track'); await p.getByRole('button', { name: 'Money back' }).tap(); await p.see('$17 is on its way back to you for Ben’s ramen.');
    await app.desk.ok('desk/bank', { down: false }); await p.see('$17 went back to your card for Ben’s ramen.'); await ben.ok('kitchen/open', {});
    // Ben changes his dish, and another tab adds the new one. The pay page here goes back to the plate, where the new dish and its allergens show.
    await p.goto('/dish/ben'); await p.locator('[data-do=add]').tap(); await p.see('Ramen'); await p.goto('/pay'); await p.see('1 × Ramen');
    await ben.ok('kitchen/drop', {}); await ben.ok('kitchen/dish', { dish: 'Shrimp bisque', price: 17, get: 'One bowl', ing: 'Shrimp, cream (milk)', has: 'Contains shellfish and milk', meat: false }); await ben.ok('kitchen/open', {});
    await q.goto('/dish/ben'); await q.locator('[data-do=add]').click(); await q.locator('#view').getByText('Shrimp bisque').first().waitFor();
    await p.see('Your plate changed in another tab.'); await p.see('Contains shellfish and milk'); assert.equal(new URL(p.url()).pathname, '/plate');
    assert.equal(await paid('Ada'), 9500);
    // A change this tab hasn't heard about yet (a tab isn't told about its own writes) still stops Pay.
    await p.locator('[data-do=count][data-key=ben][data-n="-1"]').tap();
    await p.goto('/dish/linda'); await p.locator('[data-do=add]').tap(); await p.goto('/pay'); await p.see('1 × Tamales');
    const { town } = await (await p.request.get('/api/town')).json(), had2 = await paid('Ada');
    const behind = change => p.evaluate(([c, menu]) => { const k = 'grubonia.plate', v = JSON.parse(localStorage.getItem(k)); if (c === 'add') { v.items.ellen = 1; v.menus.ellen = menu; } else v.way = 'pickup'; localStorage.setItem(k, JSON.stringify(v)); }, [change, town.dishes.find(d => d.id === 'ellen').menu]);
    await behind('add'); await press(); await p.see('Your plate changed in another tab.'); await p.see('Gyros'); assert.equal(await paid('Ada'), had2);
    // One added while the payment is on its way stays on the plate, and only what was paid for comes off.
    await p.locator('[data-do=count][data-key=ellen][data-n="-1"]').tap(); await p.goto('/pay'); await p.see('1 × Tamales');
    await p.route('**/api/order', async r => { const a = await r.fetch(); await behind('add'); await r.fulfill({ response: a }); });
    await press(); await p.see('You’re in!'); await p.unroute('**/api/order'); assert.equal(await paid('Ada'), had2 + 1500);
    await p.goto('/plate'); await p.see('Pay $18'); assert.equal(await p.locator('[data-do=count][data-key=linda]').count(), 0);
    // Pickup or bike, and when, count as the plate too.
    await p.goto('/pay'); await p.see('Where’s dinner going?'); await q.goto('/plate'); await q.getByRole('button', { name: 'Pick it up' }).click(); await p.see('Your plate changed in another tab.'); assert.equal(new URL(p.url()).pathname, '/plate');
    await p.getByRole('button', { name: 'By bike, free' }).tap();
    // Another tab saves a different card and porch after this one saved its own, before the order lands.
    await p.goto('/pay'); await p.see('Where’s dinner going?'); let slipped = 0;
    await p.route('**/api/order', async r => { if (!slipped++) await p.request.post('/api/me', { headers: { origin: app.site }, data: { address: '9 Sample Court' } }); await r.continue(); });
    await press(); await p.see('Your card or address changed in another tab.'); assert.equal(await paid('Ada'), had2 + 1500);
    await p.fill('[name=address]', '100 Sample Street'); await press(); await p.see('You’re in!'); assert.equal(await paid('Ada'), had2 + 3300); await p.unroute('**/api/order');
    // A lost answer, then all of it is refunded, then the plate changes: it doesn't say that one's paid for.
    await ben.ok('kitchen/open', {}).catch(() => {});
    await p.goto('/dish/ben'); await p.locator('[data-do=add]').tap(); await p.goto('/pay'); let lost = 2;
    await p.route('**/api/order', async r => { const a = await r.fetch(); await (lost-- > 0 ? r.fulfill({ response: a, body: '{"order":' }) : r.fulfill({ response: a })); });
    await press(); await p.see('We lost the connection.'); await ben.ok('kitchen/drop', {});
    const back = (await (await p.request.get('/api/track')).json()).orders.flatMap(o => o.lines).find(l => l.asking && l.cook === 'Ben' && l.price === 1700);
    await p.request.post('/api/money-back', { headers: { origin: app.site }, data: { line: back.id } });
    await p.goto('/dish/linda'); await p.locator('[data-do=add]').tap(); const now = await paid('Ada'); await press(); await p.see('That dinner’s off now, and your money’s back on your card.'); assert.equal(await paid('Ada'), now);
    await p.locator('[data-do=count][data-key=linda][data-n="-1"]').tap();
    // Paige signs in on the other tab. Ada's address leaves this one, and Pay here isn't Paige's money.
    await p.goto('/dish/linda'); await p.locator('[data-do=add]').tap(); await p.goto('/pay'); assert.equal(await p.inputValue('[name=address]'), '100 Sample Street'); await p.fill('[name=address]', '100 Sample Street, back door');
    const paige = await paid('Paige'); await signIn(pat);
    await p.waitForFunction(() => !document.body.innerHTML.includes('100 Sample') && ![...document.querySelectorAll('input')].some(i => i.value.includes('100 Sample')));
    assert.equal(await paid('Paige'), paige);
    // A guest is filling in the pay page when a cook signs up in another tab. The guest's address goes, and it says who's signed in.
    await nobody();
    await p.goto('/dish/linda'); await p.locator('[data-do=add]').tap(); await p.goto('/pay'); await p.fill('[name=address]', '109 Sample Street');
    await q.goto('/cooks'); await q.fill('[name=dish]', 'Pie'); await q.fill('[name=name]', 'Ava Sample'); await q.press('[name=name]', 'Enter'); await q.waitForURL('**/cooks/you'); await q.fill('[name=address]', '77 Sample Lane'); await q.fill('[name=phone]', '970-555-0166'); await q.fill('[name=password]', 'pie-pie-pie'); await q.locator('.dock .btn').click(); await q.waitForURL('**/kitchen/papers');
    await p.see('You’re signed in as Ava now.'); assert.equal(await p.inputValue('[name=address]'), '77 Sample Lane');
    // A guest presses Pay and Paige signs in elsewhere before the new account is ready. Paige isn't charged and keeps her address.
    await nobody();
    await p.goto('/dish/linda'); await p.locator('[data-do=add]').tap(); await p.goto('/pay'); for (const [k, v] of Object.entries({ name: 'Kat Sample', address: '109 Sample Street', phone: '970-555-0167', password: 'kat-kat-kat' })) await p.fill(`[name=${k}]`, v);
    // Chrome has Kat's cookie as soon as the headers land, so Paige signs in once the answer is on its way but not read.
    await p.evaluate(() => { const real = window.fetch; window.fetch = async (u, o) => { const r = await real(u, o); if (String(u).endsWith('sign-up')) { const json = r.json.bind(r); r.json = async () => { window.held = true; while (!window.go) await new Promise(ok => setTimeout(ok, 50)); return json(); }; } return r; }; });
    const own = await paid('Paige'); await press(); await p.waitForFunction(() => window.held); await signIn(pat); await p.evaluate(() => { window.go = true; });
    await p.see('You’re signed in as Paige now. Take another look.'); assert.deepEqual([await paid('Paige'), await paid('Kat')], [own, 0]); assert.ok(!(await p.content()).includes('109 Sample'));
    // The dinner moves a month while the pay page is open. A reload says so before anyone pays.
    await app.desk.ok('desk/start', { scene: 'quiet' }); await p.be('Ada', '/dish/linda'); await p.locator('[data-do=add]').tap(); await p.goto('/pay'); await p.see('Sunday, June 6');
    await next(app.desk); await p.reload(); await p.see('Dinner’s Sunday, July 4 now.'); await p.see('Sunday, July 4, 6:00');
  },
  async 'two tabs paying at the same moment'(app) {
    const p = await browser(app, PHONE), q = await p.context().newPage(), ben = await app.person().be('Ben'); q.setDefaultTimeout(8000);
    const paid = async () => (await app.desk.ok('desk')).audit.neighbors.find(n => n.name.startsWith('Ada'))?.charged ?? 0, press = t => t.locator('.dock .btn').click(), sees = (t, words) => t.locator('#view').getByText(words).first().waitFor();
    const card = async name => { const r = await p.request.post('/api/me', { headers: { origin: app.site }, data: { card: name } }); assert.equal(r.status(), 200); };
    /** Pay's answer waits until it's let go. */
    const hold = async t => { let go, sent; const until = new Promise(ok => go = ok), landed = new Promise(ok => sent = ok); await t.route('**/api/order', async r => { const a = await r.fetch(); sent(); await until; await r.fulfill({ response: a }); }, { times: 1 }); return { landed, go }; };
    const lose = (t, n) => t.route('**/api/order', async r => { const a = await r.fetch(); await r.fulfill({ response: a, body: '{"order":' }); }, { times: n });
    const add = async (t, id) => { await t.goto('/dish/' + id); await t.locator('[data-do=add]').click(); await t.waitForURL('**/plate'); };
    // Both tabs are declined, one slowly. The other pays with a good card and loses the answer. Asking again still finds that one order.
    await p.be('Ada'); await card('pm_card_visa_chargeDeclined'); await add(p, 'linda'); await p.goto('/pay'); await q.goto('/pay'); await sees(p, '1 × Tamales'); await sees(q, '1 × Tamales');
    let slow = await hold(p); await press(p); await slow.landed; await press(q); await sees(q, 'That card didn’t go through.');
    await q.getByText('Works, 4242').click(); await lose(q, 2); await press(q); await sees(q, 'We lost the connection.'); assert.equal(await paid(), 1500);
    slow.go(); await sees(p, 'That card didn’t go through.'); await press(q); await sees(q, 'You’re in!'); assert.equal(await paid(), 1500);
    // Ben changes his dish while his ramen is being paid for. The new dish on the plate wasn't bought, so it stays.
    await add(p, 'ben'); await p.goto('/pay'); await sees(p, '1 × Ramen'); slow = await hold(p); await press(p); await slow.landed;
    await ben.ok('kitchen/drop', {}); await ben.ok('kitchen/dish', { dish: 'Shrimp bisque', price: 18, get: 'One bowl', ing: 'Shrimp, cream (milk)', has: 'Contains shellfish and milk', meat: false }); await ben.ok('kitchen/open', {});
    await add(q, 'ben'); await sees(q, 'Pay $18'); slow.go(); await p.waitForURL('**/track'); assert.equal(await paid(), 3200);
    await p.goto('/plate'); await sees(p, 'Pay $18'); await p.locator('[data-do=count][data-key=ben][data-n="-1"]').click();
    // Three of the last six are being paid for when a fourth goes on. The refresh leaves it alone, and it's still there after.
    await add(p, 'russ'); for (const n of ['Pay $28', 'Pay $42']) { await p.locator('[data-do=count][data-key=russ][data-n="1"]').click(); await sees(p, n); }
    await q.goto('/plate'); await sees(q, 'Pay $42'); slow = await hold(p); await press(p); await slow.landed; await q.locator('[data-do=count][data-key=russ][data-n="1"]').click(); await sees(q, 'Pay $56');
    await q.waitForResponse('**/api/town'); await q.waitForTimeout(200); await sees(q, 'Pay $56'); slow.go(); await p.waitForURL('**/track'); assert.equal(await paid(), 7400); await sees(q, 'Pay $14');
    // The last three are paid for and both answers are lost. They stay on the plate, so asking again can find them.
    await p.goto('/plate'); for (const n of ['Pay $28', 'Pay $42']) { await p.locator('[data-do=count][data-key=russ][data-n="1"]').click(); await sees(p, n); }
    await lose(p, 2); await press(p); await sees(p, 'We lost the connection.'); await p.goto('/plate'); await sees(p, 'Pay $42'); await press(p); await sees(p, 'You’re in!'); assert.equal(await paid(), 11600);
    // The time changes in the other tab during a try that's declined: back to the plate to look, with both things said.
    await card('pm_card_visa_chargeDeclined'); await add(p, 'linda'); await p.goto('/pay'); await sees(p, '1 × Tamales'); await q.goto('/plate'); await sees(q, 'Pay $15'); slow = await hold(p); await press(p); await slow.landed;
    await q.getByRole('button', { name: '6:30' }).click(); slow.go(); await sees(p, 'Your plate changed in another tab. That card didn’t go through. You weren’t charged.'); assert.equal(new URL(p.url()).pathname, '/plate'); assert.equal(await paid(), 11600);
  },
  async 'real: five plates, a chair and a cook’s papers'(app) {
    const p = await browser(app, PHONE), w = await browser(app, { viewport: { width: 1440, height: 900 } }), enter = async q => { await q.see('Here’s your code.'); await q.fill('[name=code]', (await q.locator('#code p b').textContent())); await q.getByRole('button', { name: 'Come on in' }).click(); };
    await p.goto('/'); await p.see('Five plates to fill. One could be yours.'); assert.equal(await p.locator('.place').count(), 5); await p.snap('70-real-home-390'); await w.goto('/'); await w.see('Five plates to fill.'); await w.snap('70-real-home-1440');
    await p.locator('.place').first().tap(); await p.see('This place could be yours.'); await p.fill('[name=dish]', 'Chicken and dumplings'); await p.fill('[name=name]', 'Walt Emery'); await p.fill('[name=email]', 'walt@example.com'); await p.snap('71-real-place-390');
    await p.getByRole('button', { name: 'Send my code' }).tap(); await p.see('Here’s your code.'); await p.reload(); await p.see('If a place is still open, it’s yours.'); await p.snap('72-real-code-390');
    await p.fill('[name=code]', '12'); await p.getByRole('button', { name: 'Come on in' }).tap(); await p.see('That code didn’t work.'); await enter(p);
    await p.see('Let’s get you set.'); await p.see('Colorado leaves these out'); assert.equal(await p.locator('.tabs').count(), 0); await p.snap('73-real-papers-390');
    await p.fill('[name=price]', '14'); await p.fill('[name=get]', 'One big bowl'); await p.fill('[name=ing]', 'Chicken, flour (wheat), butter (milk)'); await p.fill('[name=has]', 'Contains wheat and milk'); await p.getByRole('button', { name: 'Save' }).first().tap(); await p.see('About 3½ hours, about $50.'); await p.waitForFunction(() => document.activeElement?.matches('[data-paper=class] summary') && /^Saved/.test(document.querySelector('#say').textContent));
    const today = await p.evaluate(() => fetch('/api/kitchen').then(r => r.json()).then(r => r.today)), save = q => p.locator(`[data-form=${q}] .btn:not(.alt)`).tap();
    await p.fill('[data-form=class] [name=day]', today); await p.locator('[name=covers]').check(); await save('class'); await p.see('I’ve sent it in'); await p.locator('[data-do=applied]').tap(); await p.see('Waiting on Colorado.'); await p.snap('74-real-number-390');
    assert.equal(await p.locator('[data-form=number] [name=day]').inputValue(), ''); await p.fill('[data-form=number] [name=day]', today); await p.fill('[name=number]', 'CF-1234'); await p.fill('[name=contact]', '970-527-1234'); await save('number'); await p.see('Your papers are done.'); await p.see('Registration CF-1234'); await p.see('Made on dinner day'); assert.equal(await p.getByRole('button', { name: /menu/ }).count(), 0); await p.snap('75-real-done-390');
    await p.getByText('Print my door sign').tap(); await p.see('Dinner’s here.'); assert.equal(await p.evaluate(() => innerWidth), 390, 'the sign fits the phone'); await p.snap('76-sign-390');
    await w.goto('/'); await w.see('Walt’s place'); await w.fill('[data-form=hungry] [name=email]', 'june@x'); await w.getByRole('button', { name: 'Save me a chair' }).click(); await w.see('That email doesn’t look right.'); assert.ok(await w.evaluate(() => { const o = document.querySelector('.oops').getBoundingClientRect(), f = document.activeElement.getBoundingClientRect(); return o.top >= 0 && f.bottom <= innerHeight && f.top - o.bottom < 80; }), 'the message is by the field'); await w.fill('[data-form=hungry] [name=email]', 'june@example.com'); await w.getByRole('button', { name: 'Save me a chair' }).click(); await w.see('Here’s your code.'); await w.snap('72-real-code-1440'); await enter(w); await w.see('You’ve got a chair.'); await w.see('1 of 5 places at the stove is taken.'); await w.snap('77-real-chair-1440');
    await w.getByRole('button', { name: 'Tell a cook you know' }).click(); await w.locator('.dock').getByText('Copied, ready to paste').waitFor(); await w.getByText('I cook too').click(); await w.see('This place could be yours.'); assert.equal(await w.locator('[name=email]').count(), 0); await w.snap('71-real-place-1440');
    await w.goto('/kitchen/papers'); await w.see('This place could be yours.'); await w.goto('/plate'); await w.see('Nothing on this plate.');
    await w.goto('/chair');
    // The answer gets lost after they're deleted: every tab still forgets them.
    const tab = await w.context().newPage(); await tab.goto('/chair'); await tab.getByText('You’ve got a chair.').waitFor(); await fetch(`http://127.0.0.1:${+new URL(app.site).port + 20000}`, { method: 'POST', body: JSON.stringify({ fault: { forget: 'lose' } }) });
    w.once('dialog', d => d.accept()); await w.getByRole('button', { name: 'Take me off the list' }).click(); await w.see('we couldn’t finish deleting your email'); await tab.getByText('Good to see you.').waitFor(); await tab.close(); await w.goto('/'); await w.see('Just hungry?');
    await p.goto('/'); await p.see('Your place'); assert.equal(await p.locator('a.place').count(), 1); await p.snap('78-real-home-mine-390'); await p.getByRole('button', { name: 'Sign out, Walt' }).tap(); await p.see('Just hungry?');
    await p.goto('/sign-in'); await p.see('Good to see you.'); await p.fill('[name=email]', 'walt@example.com'); await p.snap('79-real-sign-in-390');
    await p.emulateMedia({ colorScheme: 'dark' }); await p.goto('/'); await p.see('Walt’s place'); await p.snap('70-real-home-dark-390');
  },
};

const only = process.argv[3], names = Object.keys(WALKS).filter(n => !only || n.includes(only));
const ends = await Promise.allSettled(names.map(async (n, i) => {
  const real = n.startsWith('real'), app = await start(8151 + i, real ? { REAL: '1', PRIVATE: '' } : {});
  try { await WALKS[n](app); if (!real) assert.ok((await app.desk.ok('desk')).audit.ok, 'the books match'); console.log('✔', n); }
  finally { await Promise.all((app.open ?? []).map(c => c.close())); await app.stop(); }
}));
await chrome.close();
ends.forEach((e, i) => e.status === 'rejected' && console.log('✖', names[i], '\n ', e.reason.stack.split('\n').slice(0, 9).join('\n  ')));
problems.forEach(x => console.log('!', x));
process.exit(problems.length || ends.some(e => e.status === 'rejected') ? 1 : 0);
