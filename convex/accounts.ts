// Six-digit codes and sessions, copied from HomeZero (homezero/auth). Only our own server may call these.
// It sends hashes: neither a code nor a session's token is ever stored here.
import { mutationGeneric, type DataModelFromSchemaDefinition, type GenericMutationCtx, type MutationBuilder } from 'convex/server';
import { v, type GenericId } from 'convex/values';
import type schema from './schema.ts';

type Model = DataModelFromSchemaDefinition<typeof schema>;
type Ctx = GenericMutationCtx<Model>;
const mutation: MutationBuilder<Model, 'public'> = mutationGeneric;
declare const process: { env: Record<string, string | undefined> };

const HOUR = 3_600_000, CODE = 10 * 60_000, SESSION = 90 * 24 * HOUR, MOST_TRIES = 5;

function same(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
/** A missing secret refuses everyone. */
function guard(secret: string) {
  const real = process.env.AUTH_SECRET;
  if (!real || real.trim().length < 32 || !same(secret, real)) throw new Error('Not our server.');
}
const codeFor = (ctx: Ctx, email: string) => ctx.db.query('authCodes').withIndex('by_email', q => q.eq('email', email)).unique();
const sessionFor = (ctx: Ctx, hash: string) => ctx.db.query('authSessions').withIndex('by_secret', q => q.eq('secretHash', hash)).unique();
/** The account a live session belongs to. */
async function owner(ctx: Ctx, hash: string) {
  const s = await sessionFor(ctx, hash);
  return s && s.expiresAt > Date.now() ? ctx.db.get(s.userId) : null;
}
/** Old rows go a few at a time. Nothing relies on it: every read checks the clock. */
async function sweep(ctx: Ctx, now: number) {
  const codes = await ctx.db.query('authCodes').withIndex('by_sent', q => q.lte('sentAt', now - HOUR)).take(8);
  const sessions = await ctx.db.query('authSessions').withIndex('by_expiry', q => q.lte('expiresAt', now)).take(8);
  for (const row of [...codes, ...sessions]) await ctx.db.delete(row._id);
}
const account = v.union(v.object({ id: v.id('users'), email: v.string() }), v.null());

/** Keeps a new code. Zero when that's done, else the seconds to wait first. */
export const issue = mutation({
  args: { secret: v.string(), email: v.string(), codeHash: v.string() }, returns: v.number(),
  handler: async (ctx, { secret, email, codeHash }) => {
    guard(secret);
    const now = Date.now(), old = await codeFor(ctx, email), requests = old?.requests.filter(t => t > now - HOUR) ?? [];
    const from = Math.max(old?.codeHash ? old.sentAt + 30_000 : 0, requests.length >= 5 ? requests[0] + HOUR : 0);
    if (now < from) return Math.ceil((from - now) / 1000);
    const row = { email, codeHash, tries: 0, sentAt: now, requests: [...requests, now] };
    if (old) await ctx.db.replace(old._id, row); else await ctx.db.insert('authCodes', row);
    await sweep(ctx, now);
    return 0;
  },
});

/** Uses up a code, makes the account if it's new, and starts a session. */
export const verify = mutation({
  args: { secret: v.string(), email: v.string(), codeHash: v.string(), secretHash: v.string() }, returns: account,
  handler: async (ctx, { secret, email, codeHash, secretHash }) => {
    guard(secret);
    const now = Date.now(), row = await codeFor(ctx, email);
    if (!row?.codeHash || now >= row.sentAt + CODE || row.tries >= MOST_TRIES) return null;
    if (!same(row.codeHash, codeHash)) { await ctx.db.patch(row._id, { tries: row.tries + 1 }); return null; } // returns, so the wrong try is counted
    await ctx.db.patch(row._id, { codeHash: undefined });
    const had = await ctx.db.query('users').withIndex('by_email', q => q.eq('email', email)).unique();
    const id: GenericId<'users'> = had?._id ?? await ctx.db.insert('users', { email });
    await ctx.db.insert('authSessions', { userId: id, secretHash, expiresAt: now + SESSION });
    return { id, email };
  },
});

/** A mutation, not a query: a query's answer could be kept past the session's end. */
export const who = mutation({
  args: { secret: v.string(), secretHash: v.string() }, returns: account,
  handler: async (ctx, { secret, secretHash }) => { guard(secret); const u = await owner(ctx, secretHash); return u ? { id: u._id, email: u.email } : null; },
});

export const signOut = mutation({
  args: { secret: v.string(), secretHash: v.string() }, returns: v.null(),
  handler: async (ctx, { secret, secretHash }) => { guard(secret); const s = await sessionFor(ctx, secretHash); if (s) await ctx.db.delete(s._id); return null; },
});

/** Everything we hold here about someone: their account, codes and every session. Our server has checked it's them, and it works again if an answer was lost. */
export const forget = mutation({
  args: { secret: v.string(), account: v.id('users') }, returns: v.null(),
  handler: async (ctx, { secret, account }) => {
    guard(secret);
    const u = await ctx.db.get(account);
    if (!u) return null;
    for (const s of await ctx.db.query('authSessions').withIndex('by_user', q => q.eq('userId', u._id)).collect()) await ctx.db.delete(s._id);
    const code = await codeFor(ctx, u.email);
    if (code) await ctx.db.delete(code._id);
    await ctx.db.delete(u._id);
    return null;
  },
});
