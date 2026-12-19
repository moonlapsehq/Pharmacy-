// Which member discount a product gets. Most specific wins:
//   "No member discount" on the product > the product's own % > its category's % > the standard %.
// Prescription medicines get none unless the settings allow it (or the product has its own %).

type Pct = number | string | null;
export type DiscountRules = { standardPct: number | string; onRx: boolean };
export type DiscountItem = { discountEligible: boolean; memberDiscountPct: Pct; rxRequired: boolean };
export type DiscountSource = 'none' | 'product' | 'category' | 'standard';

const num = (v: Pct) => (v === null || v === '' ? null : Number(v));

export function discountSource(p: DiscountItem, categoryPct: Pct): DiscountSource {
  if (!p.discountEligible) return 'none';
  if (num(p.memberDiscountPct) !== null) return 'product';
  return num(categoryPct) !== null ? 'category' : 'standard';
}

/** The member discount in percent (0–100) for this product. */
export function memberDiscountPct(p: DiscountItem, categoryPct: Pct, rules: DiscountRules): number {
  const source = discountSource(p, categoryPct);
  if (source === 'none') return 0;
  if (source === 'product') return num(p.memberDiscountPct)!;
  if (p.rxRequired && !rules.onRx) return 0;
  return source === 'category' ? num(categoryPct)! : Number(rules.standardPct);
}
