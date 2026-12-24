// The real Convex functions on an in-memory database, for practice and tests on this Mac. Nothing is kept and nothing leaves.
import { createServer } from 'node:http';
import { defineTestApp } from 'convex-test';
import * as accounts from '../convex/accounts.ts';
import schema from '../convex/schema.ts';

export async function startAccounts(port, secret) {
  process.env.AUTH_SECRET = secret;
  const { api, createTest } = defineTestApp({ schema }).defineModules({ accounts }), db = createTest();
  const faults = {}; // tests only: { who: 'hold' } keeps that answer back until it's 'send', and 'lose' does the job but drops the answer
  const server = createServer(async (req, res) => {
    let body = ''; for await (const c of req) body += c;
    const reply = o => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(o)); };
    try { const { path, args, fault } = JSON.parse(body);
      if (fault) { Object.assign(faults, fault); return reply({}); }
      const name = path.split(':')[1], value = await db.mutation(api.accounts[name], args), how = faults[name];
      if (how) delete faults[name];
      if (how === 'lose') return res.destroy();
      if (how === 'hold') while (faults[name] !== 'send') await new Promise(ok => setTimeout(ok, 20));
      reply({ status: 'success', value }); }
    catch (e) { reply({ status: 'error', errorMessage: e.message }); }
  });
  await new Promise(ok => server.listen(port, '127.0.0.1', ok));
  return { url: `http://127.0.0.1:${port}`, stop: () => server.close() };
}
