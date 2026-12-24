// Draws the sign-up directions with the app's real stylesheet and stickers. Mock-ups only: nothing here is served.
// node specs/mock/sign-up/frames.mjs <output folder>
import { readFileSync, mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
const root = new URL('../../../', import.meta.url).pathname, out = process.argv[2];
mkdirSync(out, { recursive: true });

const st = (n, css = '', r = 0) => `<img class="st" style="--r:${r}deg;${css}" src="/s/${n}.webp" alt="">`;
const hero = (n, r = -3, h = 200) => st(n, `height:${h}px;margin-inline:auto`, r);
const head = (t = 'Grubonia') => `<nav class="head"><a href="#"><span>←</span>${t}</a></nav>`;
const dock = b => `<div class="dock"><div>${b}</div></div>`;
const btn = w => `<button class="btn">${w}</button>`;
const field = (l, v = '', hint = '', ph = '') => `<label class="field">${l}<input value="${v}" placeholder="${ph}">${hint && `<small>${hint}</small>`}</label>`;
const app = (body, foot, t) => `${head(t)}<main class="app gap">${body}</main>${foot ? dock(btn(foot)) : ''}`;
const item = (s, words, soft, end) => `<div class="item">${st(s)}<span>${words}${soft ? `<br><span class="soft small">${soft}</span>` : ''}</span>${end === 'ok' ? '<i class="tick">✓</i>' : end ? `<span class="next">${end}</span>` : ''}</div>`;
const style = `<style>
.choice{display:grid;gap:12px}.choice .tile{display:grid;grid-template-columns:1fr 130px;align-items:center;gap:12px;min-height:170px}.choice .tile img{width:130px;height:120px}
.code{font:400 44px Caprasimo,Georgia,serif!important;letter-spacing:.18em;text-align:center;font-variant-numeric:tabular-nums}
.places{grid-column:1/-1;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:12px}
.place{background:var(--t);color:var(--ti,var(--deep));padding:20px 14px;text-align:center;font-weight:800;display:grid;gap:14px;justify-items:center;align-content:space-between}
.place .plate{width:min(100%,170px);margin:0}.plate p{font-size:21px;padding:16%}.place .plate p{font-size:19px}
.card{background:var(--card);border-radius:6px;padding:26px 22px;font:400 25px/1.75 Caprasimo,Georgia,serif}.card input{font:600 20px "Hanken Grotesk",sans-serif;color:inherit;background:var(--bg);border:2px solid var(--edge);border-radius:6px;padding:7px 10px;vertical-align:middle}
.invite{background:var(--sun);color:var(--deep);padding:30px 24px;text-align:center;display:grid;gap:18px;justify-items:center}
@media(max-width:760px){.places{grid-template-columns:repeat(2,minmax(0,1fr))}.places .place:first-child{grid-column:1/-1}}
</style>`;
const C = { sun: '#f6c445', lav: '#cdd3ff', mint: '#bfe3d6', sky: '#dceaf4', blue: '#23418c', deep: '#16302b' };
const t = (c, ti) => `--t:${c}${ti ? `;--ti:${ti}` : ''}`;
const plate = w => `<div class="plate"><p>${w}</p></div>`;

const table = `<main class="wrap"><div class="grid">
<header class="tile mast" style="${t(C.sun)}"><h1>Grubonia</h1><div><p class="tag">Five plates to fill. One could be yours.</p><p style="margin-top:12px">Paonia, first Sunday of every month</p></div>${st('pot', 'height:260px;margin:auto', -4)}</header>
<div class="places">${[[C.lav, , 'Chicken and dumplings', 'Walt', 1], [C.blue, '#fff6e0', 'What would you make?'], [C.mint, , 'What would you make?'], ['#b2371f', '#fff6e0', 'What would you make?'], [C.sun, , 'What would you make?']].map(([c, ti, w, who]) => `<a class="place" href="#" style="${t(c, ti)}">${plate(w)}<span>${who ? who + '’s place' : 'Take this place'}</span></a>`).join('')}</div>
<section class="tile how" style="${t(C.deep, '#fff6e0')};--focus:#fff6e0"><div><h2>Just hungry? Pull up a chair.</h2><p style="margin-top:12px">We’ll email you when the first dinner opens.</p></div><div class="gap">${field('Your email', '', '', 'you@example.com')}${btn('Save me a chair')}</div></section></div></main>`;

const F = {
  'A1-door': app(`${hero('grocery-bag', 4)}<h1>What’s your email?</h1><p>We’ll send you a six-digit code. There’s no password.</p>${field('Email', 'walt@example.com')}`, 'Send my code'),
  'A2-which': app(`<h1>Hungry, or cooking?</h1><div class="choice"><a class="tile" href="#" style="${t(C.sun)}"><h2 class="h3">I’m hungry</h2>${st('dish-pupusas', '', 5)}</a><a class="tile" href="#" style="${t(C.lav)}"><h2 class="h3">I cook</h2>${st('pot', '', -4)}</a></div><p class="soft">You can do both. Pick where to start.</p>`),
  'B1-table': table,
  'B2-place': app(`<div style="width:210px;margin:auto">${plate('Chicken and dumplings')}</div><h1>This place is yours.</h1>${field('Your dish', 'Chicken and dumplings')}${field('Your name', 'Walt Emery', 'Colorado asks for your full name on the label.')}${field('Your email', 'walt@example.com', 'We’ll send a six-digit code. No password.')}`, 'Hold my place'),
  'C1-cook-card': app(`<div class="pick"><button aria-pressed="true">I cook</button><button aria-pressed="false">I’m hungry</button></div><h1 class="unseen">Tell us about you</h1><div class="card">I’m <input value="Walt Emery" style="width:180px"> and people always ask me to make <input value="chicken and dumplings" style="width:100%"> I cook in <input value="Delta" style="width:110px"> County. Write me at <input value="walt@example.com" style="width:100%"></div><p class="soft">We’ll send you a six-digit code. There’s no password.</p>`, 'That’s me'),
  'C2-hungry-card': app(`<div class="pick"><button aria-pressed="false">I cook</button><button aria-pressed="true">I’m hungry</button></div><h1 class="unseen">Tell us about you</h1><div class="card">I’m <input value="June" style="width:180px"> and I’d come running for <input value="a good pot pie" style="width:100%"> Write me at <input value="june@example.com" style="width:100%"> when dinner’s on.</div><p class="soft">We’ll send you a six-digit code. There’s no password.</p>`, 'That’s me'),
  'D1-invite': app(`<div class="invite">${st('flyer', 'height:210px', 4)}<h1>Walt, Pete saved you a place at the stove.</h1><p>Grubonia is by invitation. This one is for you.</p></div>${field('Your email', 'walt@example.com', 'We’ll send a six-digit code. No password.')}`, 'I’m in'),
  'D2-pass-it-on': app(`${hero('grocery-bag', 4, 180)}<h1>Who’s eating with you?</h1><p>You have 20 invitations, one for each plate you want to sell.</p><div class="post"><b>Text a neighbor</b><p>I’m making chicken and dumplings one Sunday soon. I saved you a chair on Grubonia.</p><button class="link">Copy with an invitation</button></div><div><h2 class="h3">Said yes</h2><div class="item"><span>June</span><i class="tick">✓</i></div><div class="item"><span>Theo</span><i class="tick">✓</i></div></div>`, 'Invite someone', 'Walt’s kitchen'),
  'S1-code': app(`<h1>Check your email.</h1><p>We sent six digits to walt@example.com. They work for ten minutes.</p><label class="field">Your code<input class="code" value="482 915" inputmode="numeric" autocomplete="one-time-code"></label><button class="link">Send a new code</button>`, 'Come on in'),
  'S2-path': app(`<nav class="tabs"><a aria-current="page">Papers</a><a>Sell</a><a>Cook</a><a>Earned</a></nav><h1>Next, the class.</h1><div>${item('pot', 'Chicken and dumplings', 'Delta County', 'ok')}${item('thermometer', 'Food safety class', 'About 3½ hours, about $50. Pick one that covers time and temperature.', 'Next')}${item('certificate', 'Colorado registration', 'You’ll need the class certificate.')}${item('grocery-bag', 'My meat comes from an inspected source')}${item('flyer', 'Your label', 'Fills itself in when your number’s here.')}${item('coin-purse', 'Your bank', 'Opens when real payments do.')}</div><a class="link">The one-page guide</a>`, 'Find a class', 'Walt’s kitchen'),
  'S3-chair': app(`${hero('bike')}<h1>You’ve got a chair, June.</h1><p>One cook is getting registered. We’ll email you when the first dinner opens. Nothing to pay, nothing to order yet.</p><a class="link">Take me off the list</a>`, 'Tell a cook you know'),
};
const chrome = await chromium.launch({ channel: 'chrome' });
for (const [id, body] of Object.entries(F)) for (const [w, h] of [[390, 844], ...(/1/.test(id) ? [[1440, 900]] : [])]) {
  let high = h;
  for (const last of [false, true]) { // measure, then draw on a fresh page tall enough: resizing one repeats its picture
  const page = await chrome.newPage({ viewport: { width: w, height: high }, deviceScaleFactor: w < 500 ? 2 : 1, colorScheme: 'light' });
  await page.route('http://mock/**', r => { const p = new URL(r.request().url()).pathname; return p === '/' ? r.fulfill({ contentType: 'text/html', body: `<!DOCTYPE html><html lang="en" data-theme="light"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="/style.css">${style}${body}` }) : r.fulfill({ body: readFileSync(root + 'public' + p), contentType: p.endsWith('css') ? 'text/css' : p.endsWith('webp') ? 'image/webp' : 'font/woff2' }); });
  await page.goto('http://mock/'); await page.evaluate(() => document.fonts.ready);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth), tall = await page.evaluate(() => document.documentElement.scrollHeight);
  if (wide > w) console.log(id, w, 'overflows to', wide);
  high = Math.max(h, tall);
  if (last) await page.screenshot({ path: `${out}/${id}-${w}.png` });
  await page.close();
  }
}
for (const id of ['flyer', 'guide']) {
  const page = await chrome.newPage({ viewport: { width: 816, height: 1056 }, deviceScaleFactor: 2, colorScheme: 'light' });
  await page.route('http://mock/**', r => { const p = new URL(r.request().url()).pathname; return r.fulfill({ body: readFileSync(root + (p === '/' ? `specs/print/${id}.html` : 'public' + p)), contentType: p === '/' ? 'text/html' : p.endsWith('css') ? 'text/css' : p.endsWith('webp') ? 'image/webp' : 'font/woff2' }); });
  await page.goto('http://mock/'); await page.evaluate(() => document.fonts.ready);
  const tall = await page.evaluate(() => Math.max(document.documentElement.scrollHeight, ...[...document.body.children].map(e => Math.ceil(e.getBoundingClientRect().bottom))));
  if (tall > 1056) console.log(id, 'runs past the page:', tall);
  await page.screenshot({ path: `${out}/${id}.png` });
  await page.pdf({ path: `${out}/${id}.pdf`, format: 'Letter', printBackground: true });
  await page.close();
}
await chrome.close();
