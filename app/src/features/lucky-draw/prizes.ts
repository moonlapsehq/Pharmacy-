// Shared by server and client. The draw itself happens in the database (0016_lucky_draw.sql);
// this table must match jaimini.lucky_draw_prize there.
export const PRIZES = [
  { key: 'try_again', label: 'Try Again', chance: 40, amount: 0 },
  { key: 'rs10', label: 'Rs. 10 off', chance: 25, amount: 10 },
  { key: 'rs20', label: 'Rs. 20 off', chance: 15, amount: 20 },
  { key: 'rs50', label: 'Rs. 50 off', chance: 10, amount: 50 },
  { key: 'rs100', label: 'Rs. 100 off', chance: 5, amount: 100 },
  { key: 'free_delivery', label: 'Free Delivery', chance: 5, amount: 0 },
] as const;

export type PrizeKey = (typeof PRIZES)[number]['key'];
export type RewardPrize = Exclude<PrizeKey, 'try_again'>;

export const prizeLabel = (key: string) => PRIZES.find((p) => p.key === key)?.label ?? key;
export const isRewardPrize = (key: string): key is RewardPrize => key !== 'try_again' && PRIZES.some((p) => p.key === key);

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
