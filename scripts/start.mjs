// Starts Grubonia on this Mac only. Refuses to start if a live Stripe key is anywhere it could be read.
import { spawn } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { refuseLiveKeys } from '../src/payments.ts';

const root = new URL('..', import.meta.url).pathname, port = process.env.PORT || '8027';
const settings = { ...process.env };
for (const f of readdirSync(root).filter(f => /^\.(env|dev\.vars)/.test(f) || /^wrangler\./.test(f))) settings[f] = readFileSync(root + f, 'utf8');
try { refuseLiveKeys(settings); } catch (e) { console.error('\nNot starting. ' + e.message + '\n'); process.exit(1); }

const data = process.env.GRUBONIA_DATA || root + '.data';
const app = spawn(root + 'node_modules/.bin/wrangler', ['dev', '--ip', '127.0.0.1', '--port', port, '--inspector-port', String(+port + 10000), '--var', 'TEST_DESK:1', '--persist-to', data, '--show-interactive-dev-session=false', '--log-level', process.env.LOG || 'warn'],
  { cwd: root, stdio: ['ignore', 'inherit', 'inherit'], env: { ...process.env, WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true', WRANGLER_LOG_PATH: data + '/logs', CI: '1' } });
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => app.kill(s));
app.on('exit', code => process.exit(code ?? 0));

const site = `http://localhost:${port}`;
for (let i = 0; i < 120; i++) {
  await new Promise(r => setTimeout(r, 250));
  const desk = await fetch(site + '/api/desk').then(r => r.json()).catch(() => null);
  if (!desk) continue;
  if (desk.error) { console.error('Not starting. ' + desk.error); app.kill(); break; }
  if (desk.empty) await fetch(site + '/api/desk/start', { method: 'POST', headers: { 'content-type': 'application/json', origin: site }, body: '{"scene":"selling"}' });
  console.log(`\nGrubonia is running.\n  The town:      ${site}\n  The test desk: ${site}/desk\n`);
  break;
}
