'use server';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { t, withActor } from '@/db';
import { requireStaff } from '@/features/auth/dal';
import { INVALID, fail, type ActionResult } from '@/lib/action';
import { env } from '@/lib/env';
import { hashToken, newOpaqueToken } from './crypto';

const m = t.membersInJaimini;
const s = t.memberSessionsInJaimini;
const r = t.memberPasswordResetsInJaimini;
const Id = z.uuid();
const RESET_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

type Result = ActionResult<{ link?: string }>;

export async function setMemberActive(input: { memberId: string; active: boolean }): Promise<Result> {
  const me = await requireStaff('members.manage');
  const parsed = z.object({ memberId: Id, active: z.boolean() }).safeParse(input);
  if (!parsed.success) return INVALID;

  return withActor(me, async (tx) => {
    const [target] = await tx.select({ id: m.id, name: m.name, active: m.active }).from(m).where(eq(m.id, parsed.data.memberId)).for('update');
    if (!target) return fail('Member not found.');
    if (target.active === parsed.data.active) return { ok: true } as const;

    await tx.update(m).set({ active: parsed.data.active }).where(eq(m.id, target.id));
    if (!parsed.data.active) {
      await tx.delete(s).where(eq(s.memberId, target.id));
    }
    const action = parsed.data.active ? 'member.reactivate' : 'member.deactivate';
    await tx.execute(sql`select jaimini.log_event(${action}, 'members', ${target.id}, ${JSON.stringify({ name: target.name })}::jsonb)`);
    revalidatePath('/members');
    return { ok: true } as const;
  });
}

export async function signOutMember(input: { memberId: string }): Promise<Result> {
  const me = await requireStaff('members.manage');
  const parsed = z.object({ memberId: Id }).safeParse(input);
  if (!parsed.success) return INVALID;

  return withActor(me, async (tx) => {
    const [target] = await tx.select({ id: m.id, name: m.name }).from(m).where(eq(m.id, parsed.data.memberId));
    if (!target) return fail('Member not found.');
    await tx.delete(s).where(eq(s.memberId, target.id));
    await tx.execute(sql`select jaimini.log_event('member.signout', 'members', ${target.id}, ${JSON.stringify({ name: target.name })}::jsonb)`);
    revalidatePath('/members');
    return { ok: true } as const;
  });
}

/** Creates a 24-hour one-time password reset link for a member (shown once, only the SHA-256 hash is stored). */
export async function createMemberResetLink(input: { memberId: string }): Promise<Result> {
  const me = await requireStaff('members.manage');
  const parsed = z.object({ memberId: Id }).safeParse(input);
  if (!parsed.success) return INVALID;

  return withActor(me, async (tx) => {
    const [target] = await tx.select({ id: m.id, name: m.name, active: m.active }).from(m).where(eq(m.id, parsed.data.memberId)).for('update');
    if (!target) return fail('Member not found.');
    if (!target.active) return fail('Reactivate this member first before creating a reset link.');

    const token = newOpaqueToken();
    const now = new Date();
    await tx.update(r).set({ usedAt: now }).where(and(eq(r.memberId, target.id), isNull(r.usedAt)));
    await tx.insert(r).values({
      memberId: target.id,
      tokenHash: hashToken(token),
      createdBy: me.id,
      expiresAt: new Date(now.getTime() + RESET_TTL_MS),
    });
    await tx.execute(sql`select jaimini.log_event('member.reset_link', 'members', ${target.id}, ${JSON.stringify({ name: target.name })}::jsonb)`);

    const origin = (env.STOREFRONT_ORIGIN ?? 'https://jaiminipharmacy.com').replace(/\/$/, '');
    revalidatePath('/members');
    return { ok: true, link: `${origin}/login/?reset=${token}` } as const;
  });
}
