import 'server-only';
import { z } from 'zod';

// Fails fast at startup if a secret is missing or malformed.
export const env = z
  .object({
    DATABASE_URL: z.string().startsWith('postgresql://'),
    BETTER_AUTH_SECRET: z.string().min(32),
    BETTER_AUTH_URL: z.url(),
    STOREFRONT_ORIGIN: z.url().optional(),
    SUPABASE_URL: z.url(),
    SUPABASE_SECRET_KEY: z.string().startsWith('sb_secret_'),
    // Shared with the website build, which sends it to /api/catalog. Unset = the feed is off.
    CATALOG_TOKEN: z.string().min(32).optional(),
    CRON_TOKEN: z.string().min(32).optional(),
    // Vercel deploy hook of the website project. Unset = the Publish button explains it isn't connected.
    VERCEL_DEPLOY_HOOK_URL: z.url().startsWith('https://api.vercel.com/v1/integrations/deploy/').optional(),
  })
  .parse(process.env);
