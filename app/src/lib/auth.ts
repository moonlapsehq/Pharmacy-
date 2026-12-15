import 'server-only';
import { drizzleAdapter } from '@better-auth/drizzle-adapter';
import { betterAuth } from 'better-auth';
import { APIError, createAuthMiddleware, getSessionFromCtx } from 'better-auth/api';
import { nextCookies } from 'better-auth/next-js';
import { haveIBeenPwned, twoFactor } from 'better-auth/plugins';
import { eq } from 'drizzle-orm';
import { db, t } from '@/db';
import { env } from '@/lib/env';
import { STAFF_MIN_PASSWORD } from '@/lib/passwords';
import { isStaffRole } from '@/lib/roles';

export const auth = betterAuth({
  appName: 'Jaimini Pharmacy',
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  trustedOrigins: [env.BETTER_AUTH_URL, ...(env.STOREFRONT_ORIGIN ? [env.STOREFRONT_ORIGIN] : [])],
  database: drizzleAdapter(db, {
    provider: 'pg',
    schema: {
      user: t.usersInJaimini,
      session: t.sessionsInJaimini,
      account: t.accountsInJaimini,
      verification: t.verificationsInJaimini,
      twoFactor: t.twoFactorsInJaimini,
      rateLimit: t.rateLimitsInJaimini,
    },
  }),
  user: {
    additionalFields: {
      // input: false = nobody can set these through sign-up or profile updates.
      role: { type: 'string', input: false, defaultValue: 'customer' },
      banned: { type: 'boolean', input: false, defaultValue: false },
    },
  },
  emailAndPassword: {
    enabled: true,
    disableSignUp: true, // customers get sign-up in phase 5; staff only through owner invites
    minPasswordLength: 8,
    maxPasswordLength: 128,
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
    cookieCache: { enabled: false }, // read from the DB every time, so deactivation is instant
  },
  rateLimit: {
    enabled: true,
    storage: 'database', // shared across serverless instances
    window: 60,
    max: 60,
    customRules: {
      '/sign-in/email': { window: 300, max: 5 },
      '/change-password': { window: 300, max: 5 },
    },
  },
  advanced: {
    cookiePrefix: 'jp',
    database: { generateId: 'uuid' },
    // Vercel (and our nginx on the VPS) overwrite x-real-ip with the real client address.
    ipAddress: { ipAddressHeaders: ['x-real-ip'] },
  },
  hooks: {
    // Staff passwords need 12+ characters (customers 8+), enforced here, not only in the form.
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== '/change-password') return;
      const next = (ctx.body as { newPassword?: unknown } | undefined)?.newPassword;
      if (typeof next === 'string' && next.length >= STAFF_MIN_PASSWORD) return;
      const s = await getSessionFromCtx(ctx);
      if (isStaffRole((s?.user as { role?: string } | undefined)?.role))
        throw new APIError('BAD_REQUEST', { message: `Use at least ${STAFF_MIN_PASSWORD} characters.` });
    }),
  },
  databaseHooks: {
    session: {
      create: {
        before: async (session) => {
          const [u] = await db
            .select({ banned: t.usersInJaimini.banned })
            .from(t.usersInJaimini)
            .where(eq(t.usersInJaimini.id, session.userId));
          if (!u || u.banned) throw new APIError('FORBIDDEN', { message: 'This account is deactivated.' });
        },
      },
    },
  },
  plugins: [twoFactor({ issuer: 'Jaimini Pharmacy' }), haveIBeenPwned(), nextCookies()],
});

export type Session = typeof auth.$Infer.Session;
