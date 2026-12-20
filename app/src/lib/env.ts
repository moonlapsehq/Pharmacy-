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
    // Supabase Cloud secret key (sb_secret_...) or a self-hosted service_role JWT.
    SUPABASE_SECRET_KEY: z.string().min(32),
    // Shared with the website build, which sends it to /api/catalog. Unset = the feed is off.
    CATALOG_TOKEN: z.string().min(32).optional(),
    CRON_TOKEN: z.string().min(32).optional(),
    // Rebuild hook of the website (Coolify deploy URL, or a Vercel deploy hook). Unset = the Publish button explains it isn't connected.
    WEBSITE_DEPLOY_HOOK_URL: z.url().startsWith('https://').optional(),
    // Bearer token for the hook, if the host needs one (Coolify API token with deploy permission).
    WEBSITE_DEPLOY_HOOK_TOKEN: z.string().min(20).optional(),
  })
  .parse(process.env);
