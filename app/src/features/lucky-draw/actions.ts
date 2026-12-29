'use server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { t, withActor } from '@/db';
import { requireStaff } from '@/features/auth/dal';
import { fail, firstIssue, INVALID, type ActionResult } from '@/lib/action';
import { PrizeSettingsInput } from './prizes';

/** Owner only: lets members spin, or pauses the game. Rewards already won stay usable. */
export async function setLuckyDrawEnabled(on: boolean): Promise<ActionResult> {
  const me = await requireStaff('luckydraw.manage');
  if (!z.boolean().safeParse(on).success) return INVALID;
  await withActor(me, (tx) => tx.update(t.settingsInJaimini).set({ luckyDrawEnabled: on }));
  revalidatePath('/', 'layout');
  return { ok: true };
}

/** Owner only: each prize's chance and the money prizes' amounts. Counts from the next spin. */
export async function saveLuckyDrawPrizes(input: unknown): Promise<ActionResult> {
  const me = await requireStaff('luckydraw.manage');
  const parsed = PrizeSettingsInput.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  await withActor(me, (tx) => tx.update(t.settingsInJaimini).set({ luckyDrawPrizes: parsed.data }));
  revalidatePath('/lucky-draw');
  return { ok: true };
}
