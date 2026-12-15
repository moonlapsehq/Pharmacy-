'use server';
import { and, eq, ne, sql } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { t, withActor } from '@/db';
import { requireStaff } from '@/lib/dal';
import { createInvite } from '@/lib/invites';
import { STAFF_ROLES } from '@/lib/roles';

type Result = { ok: true; link?: string } | { ok: false; error: string };
type Tx = Parameters<Parameters<typeof withActor>[1]>[0];

const u = t.usersInJaimini;
const Id = z.uuid();
const Role = z.enum(STAFF_ROLES);

// Locks owner rows so two owners can't demote each other at the same moment and leave none.
async function otherActiveOwners(tx: Tx, exceptId: string) {
  const rows = await tx.execute(sql`select id from jaimini.users where role = 'owner' and not banned and id <> ${exceptId} for update`);
  return rows.length;
}

async function revokeEverything(tx: Tx, userId: string) {
  await tx.delete(t.sessionsInJaimini).where(eq(t.sessionsInJaimini.userId, userId));
}

export async function addStaff(input: { name: string; email: string; role: string }): Promise<Result> {
  const me = await requireStaff('staff.manage');
  const parsed = z
    .object({ name: z.string().trim().min(1, 'Enter a name.').max(120), email: z.email('Enter a valid email.').max(254), role: Role })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const email = parsed.data.email.trim().toLowerCase();

  return withActor(me, async (tx) => {
    const [existing] = await tx.select({ id: u.id, role: u.role }).from(u).where(eq(u.email, email));
    if (existing) return { ok: false, error: existing.role === 'customer' ? 'This email is a customer account. Use a different email for staff.' : 'This person is already on the staff list.' } as const;
    const [created] = await tx.insert(u).values({ name: parsed.data.name, email, role: parsed.data.role, emailVerified: true }).returning({ id: u.id });
    const link = await createInvite(tx, created.id, me.id);
    revalidatePath('/staff');
    return { ok: true, link } as const;
  });
}

export async function changeRole(input: { userId: string; role: string }): Promise<Result> {
  const me = await requireStaff('staff.manage');
  const parsed = z.object({ userId: Id, role: Role }).safeParse(input);
  if (!parsed.success) return { ok: false, error: 'Invalid request.' };
  if (parsed.data.userId === me.id) return { ok: false, error: "You can't change your own role." };

  return withActor(me, async (tx) => {
    const [target] = await tx.select({ role: u.role }).from(u).where(and(eq(u.id, parsed.data.userId), ne(u.role, 'customer'))).for('update');
    if (!target) return { ok: false, error: 'Staff member not found.' } as const;
    if (target.role === 'owner' && parsed.data.role !== 'owner' && (await otherActiveOwners(tx, parsed.data.userId)) === 0)
      return { ok: false, error: 'There must always be at least one owner.' } as const;
    await tx.update(u).set({ role: parsed.data.role }).where(eq(u.id, parsed.data.userId));
    await revokeEverything(tx, parsed.data.userId); // new role applies from their next sign-in
    revalidatePath('/staff');
    return { ok: true } as const;
  });
}

export async function setActive(input: { userId: string; active: boolean }): Promise<Result> {
  const me = await requireStaff('staff.manage');
  const parsed = z.object({ userId: Id, active: z.boolean() }).safeParse(input);
  if (!parsed.success) return { ok: false, error: 'Invalid request.' };
  if (parsed.data.userId === me.id) return { ok: false, error: "You can't deactivate yourself." };

  return withActor(me, async (tx) => {
    const [target] = await tx.select({ role: u.role }).from(u).where(and(eq(u.id, parsed.data.userId), ne(u.role, 'customer'))).for('update');
    if (!target) return { ok: false, error: 'Staff member not found.' } as const;
    if (!parsed.data.active && target.role === 'owner' && (await otherActiveOwners(tx, parsed.data.userId)) === 0)
      return { ok: false, error: 'There must always be at least one active owner.' } as const;
    await tx.update(u).set({ banned: !parsed.data.active }).where(eq(u.id, parsed.data.userId));
    if (!parsed.data.active) {
      await revokeEverything(tx, parsed.data.userId);
      await tx.update(t.staffInvitesInJaimini).set({ usedAt: new Date() }).where(and(eq(t.staffInvitesInJaimini.userId, parsed.data.userId), sql`${t.staffInvitesInJaimini.usedAt} is null`));
    }
    revalidatePath('/staff');
    return { ok: true } as const;
  });
}

/** Forgotten password or lost phone: clears password and authenticator, signs them out, makes a new link. */
export async function resetAccess(input: { userId: string }): Promise<Result> {
  const me = await requireStaff('staff.manage');
  const parsed = z.object({ userId: Id }).safeParse(input);
  if (!parsed.success) return { ok: false, error: 'Invalid request.' };
  if (parsed.data.userId === me.id) return { ok: false, error: 'Use My account to change your own password.' };

  return withActor(me, async (tx) => {
    const [target] = await tx.select({ banned: u.banned }).from(u).where(and(eq(u.id, parsed.data.userId), ne(u.role, 'customer'))).for('update');
    if (!target) return { ok: false, error: 'Staff member not found.' } as const;
    if (target.banned) return { ok: false, error: 'Reactivate this person first.' } as const;
    await tx.delete(t.accountsInJaimini).where(and(eq(t.accountsInJaimini.userId, parsed.data.userId), eq(t.accountsInJaimini.providerId, 'credential')));
    await tx.delete(t.twoFactorsInJaimini).where(eq(t.twoFactorsInJaimini.userId, parsed.data.userId));
    await tx.update(u).set({ twoFactorEnabled: false }).where(eq(u.id, parsed.data.userId));
    await revokeEverything(tx, parsed.data.userId);
    const link = await createInvite(tx, parsed.data.userId, me.id);
    revalidatePath('/staff');
    return { ok: true, link } as const;
  });
}
