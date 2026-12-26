'use server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { t, withActor } from '@/db';
import { requireStaff } from '@/features/auth/dal';
import { INVALID, type ActionResult } from '@/lib/action';

/** Owner only: lets members spin, or pauses the game. Rewards already won stay usable. */
export async function setLuckyDrawEnabled(on: boolean): Promise<ActionResult> {
  const me = await requireStaff('luckydraw.manage');
  if (!z.boolean().safeParse(on).success) return INVALID;
  await withActor(me, (tx) => tx.update(t.settingsInJaimini).set({ luckyDrawEnabled: on }));
  revalidatePath('/', 'layout');
  return { ok: true };
}
