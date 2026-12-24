import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { request } from 'node:http';
import { test } from 'node:test';
import { start } from './help.mjs';

const settings = JSON.parse(readFileSync(new URL('../wrangler.private.jsonc', import.meta.url), 'utf8').replace(/^\s*\/\/.*$/gm, ''));
const EVERYTHING = ['/', '/dish/linda', '/desk', '/api/town', '/api/desk', '/app.js', '/settings.js', '/style.css', '/s/dish-tamales.webp', '/fonts/caprasimo.woff2', '/index.html', '/robots.txt', '/nothing-here'];
/** Like a visit to the online address, so the test desk's "only on this Mac" rule is tried too. */
const visit = (port, path, headers = {}, method = 'GET', body) => new Promise((ok, no) => {
  const r = request({ host: '127.0.0.1', port, path, method, headers: { host: 'grubonia-private.example', ...headers } }, res => { let t = ''; res.on('data', d => t += d); res.on('end', () => ok({ status: res.statusCode, headers: res.headers, text: t })); });
  r.on('error', no); r.end(body);
});

test('the online settings leave no side door', () => {
  assert.equal(settings.assets.run_worker_first, true, 'every file goes through the check');
  assert.equal(settings.preview_urls, false); assert.equal(settings.main, 'src/private.ts');
  assert.ok(settings.vars.ACCESS_ISSUER.endsWith('.cloudflareaccess.com')); assert.equal(settings.vars.OWNER_EMAIL, undefined, 'the address is a secret, not in the project');
});

test('without the owner’s own valid proof, nothing is served', async () => {
  const app = await start(8146, { PRIVATE: '1' });
  try {
    const { good, ...bad } = app.proofs, tries = { missing: {}, 'made-up': { 'cf-access-jwt-assertion': 'a.b.c' }, 'only a cookie, not the': { cookie: 'CF_Authorization=' + good }, 'only an email, not the': { 'cf-access-authenticated-user-email': 'owner@example.com' } };
    for (const [k, v] of Object.entries(bad)) tries[k] = { 'cf-access-jwt-assertion': v };
    for (const [kind, headers] of Object.entries(tries)) for (const path of EVERYTHING) {
      const r = await visit(8146, path, headers);
      assert.deepEqual([r.status, r.text], [403, 'This isn’t open.'], `${kind} proof, ${path}`); assert.match(r.headers['x-robots-tag'], /noindex/);
    }
    const post = await visit(8146, '/api/desk/clock', { 'content-type': 'application/json', origin: 'http://grubonia-private.example' }, 'POST', '{"to":"next"}');
    assert.equal(post.status, 403);
    // And with it, everything is, the desk included, away from this Mac's own address.
    const me = { 'cf-access-jwt-assertion': good };
    for (const path of EVERYTHING) { const r = await visit(8146, path, me); assert.ok(r.status < 400, path); assert.match(r.headers['x-robots-tag'], /noindex/); assert.ok(!/public/.test(r.headers['cache-control']), path); }
    const desk = JSON.parse((await visit(8146, '/api/desk', me)).text);
    assert.equal(desk.empty, false, 'it filled itself with the sample town'); assert.equal(desk.audit.ok, true); assert.equal(desk.pay, 'pretend');
  } finally { await app.stop(); }
});

test('with any setting missing, even the owner is refused; with a live Stripe key, nothing runs', async () => {
  const live = 'sk_' + 'live_' + '0123456789abcdef';
  await Promise.all([[{ ACCESS_AUD: '' }, 403], [{ OWNER_EMAIL: '' }, 403], [{ ACCESS_ISSUER: '' }, 403], [{ STRIPE_SECRET_KEY: live }, 503]].map(async ([vars, status], i) => {
    const app = await start(8147 + i, { PRIVATE: '1', EXTRA_VARS: JSON.stringify(vars) });
    try {
      const r = await visit(8147 + i, '/api/town', { 'cf-access-jwt-assertion': app.proofs.good });
      assert.equal(r.status, status, JSON.stringify(vars).replace(live, '<key>')); assert.ok(!r.text.includes(live));
    } finally { await app.stop(); }
  }));
});
