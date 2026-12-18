import type { z } from 'zod';

/**
 * What every server action returns. Expected problems (bad input, a rule, a conflict) come back as
 * { ok: false, error } with a message for the person; anything unexpected is thrown and logged.
 */
export type ActionResult<T extends object = object> = ({ ok: true } & T) | { ok: false; error: string };

export const fail = (error: string) => ({ ok: false, error }) as const;
export const INVALID = fail('Invalid request.');

/** The first validation message, for showing next to the form. */
export const firstIssue = (e: z.ZodError) => e.issues[0]?.message ?? 'Check the form and try again.';

/** Postgres error code and constraint name, through Drizzle's wrapper. */
export function pgError(e: unknown): { code?: string; constraint?: string } {
  const err = ((e as { cause?: unknown })?.cause ?? e) as { code?: string; constraint_name?: string };
  return { code: err?.code, constraint: err?.constraint_name };
}
export const UNIQUE_VIOLATION = '23505';
export const FOREIGN_KEY_VIOLATION = '23503';
