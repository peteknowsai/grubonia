// Starts a private copy of the app on its own port with its own data, and people to use it as.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** With PRIVATE=1, runs the build that goes online, signed in as its made-up owner. */
export async function start(port, env = {}) {
  const data = env.GRUBONIA_DATA || mkdtempSync(join(tmpdir(), 'grubonia-')), site = `http://localhost:${port}`;
  const app = spawn('node', [(env.PRIVATE ?? process.env.PRIVATE) ? 'test/private-start.mjs' : 'scripts/start.mjs'], { env: { ...process.env, ...env, PORT: String(port), GRUBONIA_DATA: data }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  app.stdout.on('data', d => log += d); app.stderr.on('data', d => log += d);
  await new Promise((ok, no) => {
    const t = setInterval(() => log.includes('is running') && (clearInterval(t), ok()), 100);
    app.on('exit', c => { clearInterval(t); no(new Error(`exit ${c}\n${log}`)); });
    setTimeout(() => no(new Error('never started\n' + log)), 60_000).unref();
  });
  const stop = (keep) => new Promise(done => { app.on('exit', () => { if (!keep) rmSync(data, { recursive: true, force: true }); done(); }); app.kill('SIGTERM'); });
  const proofs = JSON.parse(log.match(/^PROOFS (.*)$/m)?.[1] ?? '{}'), pass = proofs.good ? { 'cf-access-jwt-assertion': proofs.good } : {};
  if (proofs.good) await fetch(site + '/api/town', { headers: pass }); // the first visit fills the town
  return { site, data, stop, proofs, pass, log: () => log, person: () => new Person(site, pass), desk: new Person(site, pass) };
}

export class Person {
  cookie = '';
  constructor(site, pass = {}) { this.site = site; this.pass = pass; }
  async raw(path, body, headers = {}) {
    // The screen always sends the menu it showed.
    if (path === 'swap' && body.cook && !body.menu) body = { ...body, menu: (await (await fetch(`${this.site}/api/town`, { headers: this.pass })).json()).town.dishes.find(d => d.id === body.cook)?.menu ?? 1 };
    const r = await fetch(`${this.site}/api/${path}`, body === undefined ? { headers: { cookie: this.cookie, ...this.pass } } : { method: 'POST', headers: { 'content-type': 'application/json', origin: this.site, cookie: this.cookie, ...this.pass, ...headers }, body: JSON.stringify(body) });
    const set = r.headers.get('set-cookie');
    if (set) this.cookie = set.split(';')[0];
    return { status: r.status, ...(await r.json()) };
  }
  /** Like raw, but anything other than success is a test failure. */
  async ok(path, body) { const r = await this.raw(path, body); if (r.status !== 200) throw new Error(`${path}: ${r.status} ${r.error}`); return r; }
  async be(name) { const d = await this.ok('desk'), u = d.people.find(p => p.name.startsWith(name)); if (!u) throw new Error('Nobody called ' + name); await this.ok('desk/be', { user: u.id }); return this; }
  /** Orders like the screen does. items: { linda: 2, 'nora:vegan': 1 } */
  async order(items, more = {}) {
    const { town } = await this.ok('town'), list = Object.entries(items).map(([k, qty]) => { const [cook, style = 'classic'] = k.split(':'); return { cook, menu: town.dishes.find(d => d.id === cook)?.menu ?? 1, style, qty }; });
    const total = list.reduce((a, i) => a + i.qty * (town.dishes.find(d => d.id === i.cook)?.price ?? 1), 0);
    return this.raw('order', { key: crypto.randomUUID(), night: town.night.date, way: 'bike', slot: '6:00', address: town.me?.address ?? '', card: town.me?.card ?? '', items: list, total, ...more });
  }
}
export const dish = (r, id) => r.town.dishes.find(d => d.id === id);
export const next = async (desk, times = 1) => { let r; while (times--) r = await desk.ok('desk/clock', { to: 'next' }); return r; };
export const until = (desk, date, hour, minute = 0) => desk.ok('desk/clock', { date, hour, minute });
