// The private online copy. Every request, for a page, script, sticker, the test desk or data, has to carry
// Cloudflare Access's signed proof that it's the owner. Anything else is refused, and so is everything if the
// settings are missing. Nothing in here can switch the check off.
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';
import app from './index.ts';
export { Town } from './town.ts';
export { PretendStripe } from './pretend.ts';

let keys: JWTVerifyGetKey | undefined;
/** Access puts the proof on after someone signs in. Cloudflare doesn't hand `ctx.access` to a Worker with static files, so it's checked here. */
export async function isOwner(req: Request, env: Env): Promise<boolean> {
  const { ACCESS_ISSUER: issuer, ACCESS_AUD: audience, OWNER_EMAIL: owner } = env, proof = req.headers.get('cf-access-jwt-assertion');
  if (!issuer || !audience || !owner || !proof) return false;
  try {
    keys ??= createRemoteJWKSet(new URL('/cdn-cgi/access/certs', issuer));
    const { payload } = await jwtVerify(proof, keys, { issuer, audience, algorithms: ['RS256'], requiredClaims: ['exp', 'email'] });
    return payload.type === 'app' && String(payload.email).toLowerCase() === owner.toLowerCase();
  } catch { return false; }
}

export default {
  async fetch(req, env) {
    const res = await isOwner(req, env) ? await app.fetch(req, env) : new Response('This isn’t open.', { status: 403, headers: { 'cache-control': 'no-store' } });
    const out = new Response(res.body, res);
    out.headers.set('x-robots-tag', 'noindex, nofollow, noarchive');
    out.headers.set('cache-control', (out.headers.get('cache-control') ?? 'no-store').replace('public', 'private'));
    return out;
  },
} satisfies ExportedHandler<Env>;
