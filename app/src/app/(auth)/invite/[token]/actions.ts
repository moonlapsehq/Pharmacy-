'use server';
import { and, eq, isNull } from 'drizzle-orm';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { t, withActor } from '@/db';
import { hashPassword } from 'better-auth/crypto';
import { clientIp } from '@/features/auth/dal';
import { findValidInvite } from '@/features/staff/invites';
import { isBreachedPassword, STAFF_MIN_PASSWORD } from '@/features/auth/passwords';

const Input = z
  .object({
    token: z.string().max(64),
    password: z.string().min(STAFF_MIN_PASSWORD, `Use at least ${STAFF_MIN_PASSWORD} characters.`).max(128),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: 'The two passwords are different.' });

export async function acceptInvite(_: unknown, form: FormData): Promise<{ error: string }> {
  const parsed = Input.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { token, password } = parsed.data;

  // The link is the only credential here, so check it again on the server.
  const invite = await findValidInvite(token);
  if (!invite) return { error: 'This link no longer works. Ask the owner for a new one.' };
  if (await isBreachedPassword(password)) return { error: 'This password appears in known data leaks. Choose a different one.' };

  const hash = await hashPassword(password); // same scrypt format Better Auth verifies at sign-in
  const used = await withActor({ id: invite.userId, role: invite.role, ip: await clientIp() }, async (tx) => {
    // Mark used first; if two tabs submit at once, only one wins.
    const rows = await tx
      .update(t.staffInvitesInJaimini)
      .set({ usedAt: new Date() })
      .where(and(eq(t.staffInvitesInJaimini.id, invite.id), isNull(t.staffInvitesInJaimini.usedAt)))
      .returning({ id: t.staffInvitesInJaimini.id });
    if (rows.length !== 1) return false;
    await tx.delete(t.accountsInJaimini).where(and(eq(t.accountsInJaimini.userId, invite.userId), eq(t.accountsInJaimini.providerId, 'credential')));
    await tx.insert(t.accountsInJaimini).values({ userId: invite.userId, accountId: invite.userId, providerId: 'credential', password: hash });
    await tx.delete(t.sessionsInJaimini).where(eq(t.sessionsInJaimini.userId, invite.userId));
    return true;
  });
  if (!used) return { error: 'This link was just used. Ask the owner for a new one.' };
  redirect('/login?note=invited');
}
