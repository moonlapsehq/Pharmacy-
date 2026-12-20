import 'server-only';
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { env } from '@/lib/env';
import * as relations from './relations';
import * as schema from './schema';

const globalForDb = globalThis as unknown as { pg?: ReturnType<typeof postgres> };
// Use Supabase's SESSION pooler (port 5432) or a direct connection: through the transaction pooler
// (6543) backends got stuck mid-query ("active / ClientRead") for minutes. One query in flight per
// connection, parallel work spreads over the pool; prepare: false keeps either pooler safe.
// The session pooler allows 15 clients in all. On Vercel every server instance has its own pool,
// so each keeps at most 2 and closes them after 5 idle seconds instead of holding them.
// ponytail: fine for a staff dashboard; many busy instances at once would need the transaction pooler.
const onVercel = !!process.env.VERCEL;
const client =
  globalForDb.pg ??
  postgres(env.DATABASE_URL, {
    prepare: false,
    max: onVercel ? 2 : 5,
    idle_timeout: onVercel ? 5 : 30,
    connect_timeout: 10,
    max_pipeline: 1,
  } as Parameters<typeof postgres>[1] /* max_pipeline: runtime option, missing from the 3.4 types */);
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
