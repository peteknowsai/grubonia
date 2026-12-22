// Runs the build that goes online, on this Mac, with a stand-in for Cloudflare's sign-in keys.
// Prints one valid proof for its made-up owner. Used by help.mjs when PRIVATE=1, and by private.test.mjs.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { convertV4MiniflareOptions, Miniflare, Response } from 'miniflare';

const root = new URL('..', import.meta.url).pathname, out = mkdtempSync(join(tmpdir(), 'grubonia-build-'));
execFileSync(root + 'node_modules/.bin/wrangler', ['deploy', '-c', 'wrangler.private.jsonc', '--dry-run', '--outdir', out], { cwd: root, stdio: 'ignore', env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false', WRANGLER_LOG_PATH: out + '/logs' } });
const settings = JSON.parse(readFileSync(root + 'wrangler.private.jsonc', 'utf8').replace(/^\s*\/\/.*$/gm, ''));
const issuer = settings.vars.ACCESS_ISSUER, aud = 'test-aud', owner = 'owner@example.com';
const { publicKey, privateKey } = await generateKeyPair('RS256'), stranger = await generateKeyPair('RS256');
const jwk = { ...await exportJWK(publicKey), kid: 'k1', alg: 'RS256', use: 'sig' };
const proof = ({ key = privateKey, kid = 'k1', iss = issuer, to = aud, email = owner, until = '2h', type = 'app' } = {}) =>
  new SignJWT({ email, type }).setProtectedHeader({ alg: 'RS256', kid }).setIssuer(iss).setAudience([to]).setIssuedAt().setExpirationTime(until).sign(key);

const extra = JSON.parse(process.env.EXTRA_VARS || '{}');
const mf = new Miniflare({ ...convertV4MiniflareOptions({
  name: settings.name, host: '127.0.0.1', port: +process.env.PORT, modules: true, rootPath: out, modulesRoot: out, scriptPath: out + '/private.js', compatibilityDate: settings.compatibility_date,
  assets: { directory: root + 'public', binding: 'ASSETS', routerConfig: { invoke_user_worker_ahead_of_assets: settings.assets.run_worker_first === true, has_user_worker: true }, assetConfig: { not_found_handling: settings.assets.not_found_handling } },
  durableObjects: Object.fromEntries(settings.durable_objects.bindings.map(b => [b.name, { className: b.class_name, useSQLite: true }])),
  bindings: { ...settings.vars, ACCESS_AUD: aud, OWNER_EMAIL: owner, ...extra },
  outboundService: r => r.url === issuer + '/cdn-cgi/access/certs' ? Response.json({ keys: [jwk] }) : new Response('Nothing else is reachable', { status: 502 }),
}), resourcePersistencePath: process.env.GRUBONIA_DATA });
await mf.ready;
process.on('SIGTERM', async () => { await mf.dispose(); rmSync(out, { recursive: true, force: true }); process.exit(0); });
console.log('PROOFS ' + JSON.stringify({
  good: await proof(), forged: await proof({ key: stranger.privateKey }), 'unknown key': await proof({ key: stranger.privateKey, kid: 'k2' }), expired: await proof({ until: new Date(Date.now() - 1000) }),
  'another app’s': await proof({ to: 'another-app' }), 'another team’s': await proof({ iss: 'https://someone.cloudflareaccess.com' }), 'another person’s': await proof({ email: 'stranger@example.com' }), 'the wrong kind of': await proof({ type: 'org' }),
}));
console.log('is running');
