import { z } from 'zod';

// Shared by server and client. The owner sets each prize's chance (and the money prizes' amount)
// in the dashboard; the database keeps them on the settings row, checks them and draws from them
// (db/migrations/0017_lucky_draw_prizes.sql). Keys are fixed slots: rs10 is "the first money
// prize", whatever its amount now is.
export const PRIZES = [
  { key: 'try_again', name: 'Try Again', money: false },
  { key: 'rs10', name: 'Money prize 1', money: true },
  { key: 'rs20', name: 'Money prize 2', money: true },
  { key: 'rs50', name: 'Money prize 3', money: true },
  { key: 'rs100', name: 'Money prize 4', money: true },
  { key: 'free_delivery', name: 'Free Delivery', money: false },
] as const;

export type PrizeKey = (typeof PRIZES)[number]['key'];
export type RewardPrize = Exclude<PrizeKey, 'try_again'>;
export type PrizeSetting = { chance: number; amount?: number };
export type PrizeSettings = Record<PrizeKey, PrizeSetting>;

export const MAX_PRIZE_RS = 1000;

/** What members and staff read: "Rs. 15 off", "Free Delivery", "Try Again". */
export function prizeLabel(key: string, amount?: number | string | null) {
  if (key === 'try_again') return 'Try Again';
  if (key === 'free_delivery') return 'Free Delivery';
  return `Rs. ${Number(amount ?? 0).toLocaleString('en-IN')} off`;
}
export const isRewardPrize = (key: string): key is RewardPrize => key !== 'try_again' && PRIZES.some((p) => p.key === key);

const whole = (min: number, max: number, what: string) =>
  z.number({ error: `Enter the ${what}.` }).int(`The ${what} must be a whole number.`).min(min, `The ${what} must be at least ${min}.`).max(max, `The ${what} can be at most ${max.toLocaleString('en-IN')}.`);
const chance = whole(0, 100, 'chance');
const money = z.object({ chance, amount: whole(1, MAX_PRIZE_RS, 'amount') }).strict();
const plain = z.object({ chance }).strict();

/** The same rules the database checks (lucky_draw_prizes_ok), with words for the owner. */
export const PrizeSettingsInput = z
  .object({ try_again: plain, rs10: money, rs20: money, rs50: money, rs100: money, free_delivery: plain })
  .strict()
  .refine((p) => Object.values(p).reduce((n, v) => n + v.chance, 0) === 100, 'The chances must add up to exactly 100%.');

/** The prizes on the wheel (chance above 0). The website puts them in its own wheel order. No chances: those stay private. */
export function wheelPrizes(p: PrizeSettings) {
  return PRIZES.filter((x) => p[x.key].chance > 0).map((x) => ({ prize: x.key, amount: p[x.key].amount ?? 0 }));
}

/**
 * What a won reward does to an order. Money comes off the server-checked total, never below 0
 * and never as cash back. With prices still to confirm, the rest is noted for staff. A money
 * reward that can't take anything off (nothing priced, nothing to confirm) is kept for later;
 * Free Delivery is kept on a store-pickup order.
 */
export function rewardForOrder(
  reward: { prize: string; amount: number },
  order: { total: number; hasUnpricedItems: boolean; fulfillment: string }
): { apply: false } | { apply: true; prize: RewardPrize; amount: number; discount: number } {
  if (!isRewardPrize(reward.prize)) return { apply: false };
  if (reward.prize === 'free_delivery') {
    return order.fulfillment === 'pickup' ? { apply: false } : { apply: true, prize: reward.prize, amount: 0, discount: 0 };
  }
  const amount = Math.max(0, reward.amount);
  const discount = Math.round(Math.min(amount, Math.max(0, order.total)) * 100) / 100;
  if (discount <= 0 && !order.hasUnpricedItems) return { apply: false };
  return { apply: true, prize: reward.prize, amount, discount };
}
