// Who has an account, and nothing else. Dishes, papers and dinners stay in the town's own database (src/town.ts).
import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';

export default defineSchema({
  users: defineTable({ email: v.string() }).index('by_email', ['email']),
  authCodes: defineTable({
    email: v.string(), codeHash: v.optional(v.string()), tries: v.number(), sentAt: v.number(),
    requests: v.array(v.number()), // the last hour's, five at most. A new code keeps this count.
  }).index('by_email', ['email']).index('by_sent', ['sentAt']),
  authSessions: defineTable({ userId: v.id('users'), secretHash: v.string(), expiresAt: v.number() })
    .index('by_user', ['userId']).index('by_secret', ['secretHash']).index('by_expiry', ['expiresAt']),
});
