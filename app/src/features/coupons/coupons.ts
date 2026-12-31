import { z } from 'zod';
import { formatDateTime, nepalToUtc } from '@/lib/format';

// Coupon rules and wording, shared by server and client. The database decides who may use a coupon
// (coupon_problem in db/migrations/0019_coupons.sql); this file works out what it takes off.
// The website previews the same sum: couponPreview in src/order.js.

export type CouponKind = 'percent' | 'amount';
export type CouponRule = { kind: CouponKind; value: number; maxDiscount: number | null; minOrder: number | null };

const rs = (n: number) => `Rs. ${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const round2 = (n: number) => Math.round(n * 100) / 100;

export const couponLabel = (c: Pick<CouponRule, 'kind' | 'value'>) => (c.kind === 'percent' ? `${c.value}% off` : `${rs(c.value)} off`);

/** How customers may type a code: any capitals, stray spaces. */
export const normalizeCode = (s: string) => s.replace(/\s+/g, '').toUpperCase();

/** The small print, in the order customers care about it. */
export function couponConditions(c: CouponRule & { firstOrderOnly: boolean; endsAt: Date | string | null }) {
  return [
    c.firstOrderOnly ? 'First order only' : 'One use per customer',
    ...(c.minOrder ? [`Orders of ${rs(c.minOrder)} or more`] : []),
    ...(c.maxDiscount ? [`Up to ${rs(c.maxDiscount)} off`] : []),
    ...(c.endsAt ? [`Until ${formatDateTime(c.endsAt)}`] : []),
  ];
}

/**
 * What a coupon takes off an order, after the member discount. It never covers prescription
 * medicines or products with no member discount. `rest`: some covered items get their price on
 * WhatsApp, so staff take more off then.
 */
export function couponForOrder(
  c: CouponRule,
  order: { total: number; covered: number; coveredUnpriced: boolean }
): { ok: false; error: string } | { ok: true; discount: number; rest: boolean } {
  if (c.minOrder && order.total < c.minOrder) {
    return { ok: false, error: `This coupon needs an order of ${rs(c.minOrder)} or more. Add ${rs(round2(c.minOrder - order.total))} more to use it.` };
  }
  if (order.covered <= 0 && !order.coveredUnpriced) {
    return { ok: false, error: 'This coupon does not cover the items in your cart (prescription medicines and products without a discount are not included).' };
  }
  const full = c.kind === 'percent' ? Math.min(Math.round((order.covered * c.value) / 100), c.maxDiscount ?? Infinity) : c.value;
  const discount = round2(Math.min(full, order.covered));
  const limit = c.kind === 'percent' ? (c.maxDiscount ?? Infinity) : c.value;
  return { ok: true, discount, rest: order.coveredUnpriced && discount < limit };
}

/** For staff and the customer: what still comes off once WhatsApp prices are known. */
export function couponRestNote(c: { kind: CouponKind; value: number; maxDiscount: number | null; discount: number; rest: boolean }) {
  if (!c.rest) return '';
  const what = 'the items priced on WhatsApp (not prescription medicines or no-discount products)';
  if (c.kind === 'amount') return `Take up to ${rs(round2(c.value - c.discount))} more off ${what}.`;
  return `Take ${c.value}% off ${what}${c.maxDiscount ? `, up to ${rs(round2(c.maxDiscount - c.discount))} more` : ''}.`;
}

/** Why the database refused a coupon, in words for the customer. */
export const COUPON_PROBLEM: Record<string, string> = {
  off: 'This coupon code is not valid. Check the spelling and try again.',
  early: 'This coupon has not started yet.',
  ended: 'This coupon has expired.',
  used: 'You have already used this coupon.',
  not_first: 'This coupon is only for a first order.',
  gone: 'This coupon has been fully used.',
};

export type CouponStatus = 'on' | 'scheduled' | 'ended' | 'gone' | 'off';
export function couponStatus(c: { active: boolean; startsAt: Date | null; endsAt: Date | null; maxUses: number | null }, uses: number, now: Date): CouponStatus {
  if (!c.active) return 'off';
  if (c.endsAt && c.endsAt <= now) return 'ended';
  if (c.maxUses !== null && uses >= c.maxUses) return 'gone';
  return c.startsAt && c.startsAt > now ? 'scheduled' : 'on';
}

// --- The owner's form ---

const whole = (what: string, max: number) =>
  z.preprocess(
    (v) => (typeof v === 'string' ? (v.trim() === '' ? null : Number(v)) : v),
    z.number({ error: `Enter the ${what} as a number.` }).int(`The ${what} must be a whole number.`).min(1, `The ${what} must be at least 1.`).max(max, `The ${what} can be at most ${max.toLocaleString('en-IN')}.`).nullable()
  );
const when = (what: string) =>
  z
    .string()
    .trim()
    .transform((v, ctx) => {
      if (!v) return null;
      const d = nepalToUtc(v);
      if (Number.isNaN(d.getTime())) {
        ctx.addIssue({ code: 'custom', message: `Check the ${what}.` });
        return z.NEVER;
      }
      return d;
    });

export const CouponInput = z
  .object({
    name: z.string().trim().min(1, 'Enter a name for the coupon.').max(60, 'Keep the name under 60 characters.'),
    code: z.string().transform(normalizeCode).pipe(z.string().regex(/^[A-Z0-9]{3,20}$/, 'The code needs 3 to 20 letters or numbers, no spaces or symbols.')),
    kind: z.enum(['percent', 'amount']),
    value: whole('discount', 100_000),
    maxDiscount: whole('most it can take off', 100_000),
    minOrder: whole('minimum order', 1_000_000),
    isPublic: z.boolean(),
    firstOrderOnly: z.boolean(),
    active: z.boolean(),
    startsAt: when('start date'),
    endsAt: when('end date'),
    maxUses: whole('number of uses', 1_000_000),
  })
  .transform((c, ctx) => {
    const bad = (message: string) => {
      ctx.addIssue({ code: 'custom', message });
      return z.NEVER;
    };
    if (c.value === null) return bad('Enter the discount.');
    if (c.kind === 'percent' && c.value > 100) return bad('A percentage can be at most 100.');
    if (c.startsAt && c.endsAt && c.endsAt <= c.startsAt) return bad('The end must be after the start.');
    return { ...c, value: c.value, maxDiscount: c.kind === 'percent' ? c.maxDiscount : null };
  });
export type CouponFormValues = {
  name: string;
  code: string;
  kind: CouponKind;
  value: string;
  maxDiscount: string;
  minOrder: string;
  isPublic: boolean;
  firstOrderOnly: boolean;
  active: boolean;
  startsAt: string;
  endsAt: string;
  maxUses: string;
};
export const EMPTY_COUPON: CouponFormValues = {
  name: '', code: '', kind: 'percent', value: '', maxDiscount: '', minOrder: '', isPublic: true, firstOrderOnly: false, active: true, startsAt: '', endsAt: '', maxUses: '',
};
