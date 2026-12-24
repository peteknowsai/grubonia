// The real Convex functions on an in-memory database, for practice and tests on this Mac. Nothing is kept and nothing leaves.
import { createServer } from 'node:http';
import { defineTestApp } from 'convex-test';
import * as accounts from '../convex/accounts.ts';
import schema from '../convex/schema.ts';

export async function startAccounts(port, secret) {
  process.env.AUTH_SECRET = secret;
  const { api, createTest } = defineTestApp({ schema }).defineModules({ accounts }), db = createTest();
  const server = createServer(async (req, res) => {
    let body = ''; for await (const c of req) body += c;
    const reply = o => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(o)); };
    try { const { path, args } = JSON.parse(body); reply({ status: 'success', value: await db.mutation(api.accounts[path.split(':')[1]], args) }); }
    catch (e) { reply({ status: 'error', errorMessage: e.message }); }
  });
  await new Promise(ok => server.listen(port, '127.0.0.1', ok));
  return { url: `http://127.0.0.1:${port}`, stop: () => server.close() };
}
