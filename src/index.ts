import { refuseLiveKeys } from './payments.ts';
export { Town } from './town.ts';
export { PretendStripe } from './pretend.ts';

export default {
  async fetch(req, env) {
    try { refuseLiveKeys(env as unknown as Record<string, unknown>); }
    catch (e) { return Response.json({ error: (e as Error).message }, { status: 503 }); }
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    if (req.method === 'POST' && (req.headers.get('origin') !== url.origin || !req.headers.get('content-type')?.startsWith('application/json')))
      return Response.json({ error: 'That came from somewhere else.' }, { status: 403 });
    // Real people and sample people never share a database.
    return env.TOWN.get(env.TOWN.idFromName(env.REAL_TOWN === '1' ? 'real' : 'town')).fetch(req);
  },
} satisfies ExportedHandler<Env>;
