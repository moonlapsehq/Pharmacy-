'use server';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { t, withActor } from '@/db';
import { requireStaff } from '@/features/auth/dal';
import { INVALID, fail, type ActionResult } from '@/lib/action';
import { env } from '@/lib/env';
import { hashToken, newOpaqueToken } from './crypto';
import { canTransitionOrderStatus } from './orders';
import { RX_STATUSES, RX_STATUS_LABEL } from './prescriptions';

const m = t.membersInJaimini;
const s = t.memberSessionsInJaimini;
const r = t.memberPasswordResetsInJaimini;
const o = t.memberOrdersInJaimini;
const rx = t.memberPrescriptionsInJaimini;
const Id = z.uuid();
const RESET_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

type Result = ActionResult<{ link?: string }>;

export async function updateMemberOrderStatus(input: {
  orderId: string;
  status: 'approved' | 'completed' | 'cancelled';
  staffNote?: string;
}): Promise<ActionResult> {
  const me = await requireStaff('members.orders');
  const parsed = z
    .object({
      orderId: Id,
      status: z.enum(['approved', 'completed', 'cancelled']),
      staffNote: z.string().trim().max(300, 'Keep the note under 300 characters.').optional(),
    })
    .safeParse(input);
  if (!parsed.success) return INVALID;

  return withActor(me, async (tx) => {
    const [target] = await tx
      .select({
        id: o.id,
        memberId: o.memberId,
        orderRef: o.orderRef,
        status: o.status,
        memberName: m.name,
      })
      .from(o)
      .innerJoin(m, eq(m.id, o.memberId))
      .where(eq(o.id, parsed.data.orderId))
      .for('update');

    if (!target) return fail('Order not found.');
    if (!canTransitionOrderStatus(target.status, parsed.data.status)) {
      return fail(`Order #${target.orderRef} is already ${target.status} and cannot be changed to ${parsed.data.status}.`);
    }

    const now = new Date();
    const note = parsed.data.staffNote?.trim() || null;
    await tx
      .update(o)
      .set({
        status: parsed.data.status,
        reviewedBy: me.id,
        reviewedAt: now,
        ...(note !== null ? { staffNote: note } : {}),
      })
      .where(eq(o.id, target.id));

    await tx.execute(
      sql`select jaimini.log_event(${`member.order.${parsed.data.status}`}, 'member_orders', ${target.id}, ${JSON.stringify({ orderRef: target.orderRef, name: target.memberName })}::jsonb)`
    );
    revalidatePath('/members');
    revalidatePath(`/members/${target.memberId}`);
    return { ok: true } as const;
  });
}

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
    revalidatePath(`/members/${target.id}`);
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
    revalidatePath(`/members/${target.id}`);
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
    revalidatePath(`/members/${target.id}`);
    return { ok: true, link: `${origin}/login/?reset=${token}` } as const;
  });
}

/** A pharmacist marks a prescription as checked, rejected or needing more information. */
export async function updatePrescriptionStatus(input: { prescriptionId: string; status: string; staffNote?: string }): Promise<ActionResult> {
  const me = await requireStaff('prescriptions.review');
  const parsed = z
    .object({
      prescriptionId: Id,
      status: z.enum(RX_STATUSES),
      staffNote: z.string().trim().max(300, 'Keep the note under 300 characters.').optional(),
    })
    .safeParse(input);
  if (!parsed.success) return INVALID;

  return withActor(me, async (tx) => {
    const [target] = await tx
      .select({ id: rx.id, memberId: rx.memberId, rxRef: rx.rxRef, memberName: m.name })
      .from(rx)
      .innerJoin(m, eq(m.id, rx.memberId))
      .where(eq(rx.id, parsed.data.prescriptionId))
      .for('update');
    if (!target) return fail('Prescription not found.');

    const note = parsed.data.staffNote?.trim();
    await tx
      .update(rx)
      .set({ status: parsed.data.status, reviewedBy: me.id, reviewedAt: new Date(), ...(note ? { staffNote: note } : {}) })
      .where(eq(rx.id, target.id));
    await tx.execute(
      sql`select jaimini.log_event('member.rx.status', 'member_prescriptions', ${target.id}, ${JSON.stringify({ rxRef: target.rxRef, name: target.memberName, status: RX_STATUS_LABEL[parsed.data.status] })}::jsonb)`
    );
    revalidatePath(`/members/${target.memberId}`);
    return { ok: true } as const;
  });
}
