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
  })
  .parse(process.env);
