import 'server-only';
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { env } from '@/lib/env';
import * as relations from './relations';
import * as schema from './schema';

// Connects as jaimini_app through the transaction pooler (prepare: false is required there).
const globalForDb = globalThis as unknown as { pg?: ReturnType<typeof postgres> };
const client = globalForDb.pg ?? postgres(env.DATABASE_URL, { prepare: false, max: 5 });
if (process.env.NODE_ENV !== 'production') globalForDb.pg = client;

export const db = drizzle(client, { schema: { ...schema, ...relations } });
export * as t from './schema';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

// Every change made by a signed-in staff member goes through here, so the audit
// triggers record who did it and from which IP.
export function withActor<T>(actor: { id: string; role: string; ip?: string | null }, fn: (tx: Tx) => Promise<T>) {
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`select set_config('jaimini.actor_id', ${actor.id}, true), set_config('jaimini.actor_role', ${actor.role}, true), set_config('jaimini.ip', ${actor.ip ?? ''}, true)`
    );
    return fn(tx);
  });
}
