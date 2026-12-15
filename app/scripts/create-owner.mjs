// Creates an owner account and prints a one-time link to set the password.
// Usage (inside app/): npm run create-owner -- "Full Name" email@example.com
import { createHash, randomBytes } from 'node:crypto';
import postgres from 'postgres';

const [name, rawEmail] = process.argv.slice(2);
const email = rawEmail?.trim().toLowerCase();
if (!name || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error('Usage: npm run create-owner -- "Full Name" email@example.com');
  process.exit(1);
}

const sql = postgres(process.env.DATABASE_URL, { prepare: false, max: 1 });
try {
  const token = randomBytes(32).toString('base64url');
  await sql.begin(async (tx) => {
    await tx`select set_config('jaimini.actor_role', 'cli', true)`;
    const [existing] = await tx`select id, role from jaimini.users where email = ${email}`;
    if (existing && existing.role !== 'owner') throw new Error(`${email} already exists as ${existing.role}.`);
    const [user] = existing
      ? [existing]
      : await tx`insert into jaimini.users (name, email, role, email_verified) values (${name}, ${email}, 'owner', true) returning id`;
    await tx`update jaimini.staff_invites set used_at = now() where user_id = ${user.id} and used_at is null`;
    await tx`insert into jaimini.staff_invites (user_id, token_hash, expires_at)
             values (${user.id}, ${createHash('sha256').update(token).digest('hex')}, now() + interval '48 hours')`;
  });
  console.log(`Owner ${email} ready. One-time link (48 hours):\n${process.env.BETTER_AUTH_URL}/invite/${token}`);
} finally {
  await sql.end();
}
