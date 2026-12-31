import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CouponInput, EMPTY_COUPON, couponForOrder, couponRestNote, couponStatus, normalizeCode, type CouponRule } from './coupons';

const pct = (o: Partial<CouponRule> = {}): CouponRule => ({ kind: 'percent', value: 10, maxDiscount: null, minOrder: null, ...o });
const rs = (value: number, o: Partial<CouponRule> = {}): CouponRule => ({ kind: 'amount', value, maxDiscount: null, minOrder: null, ...o });
const order = (total: number, covered = total, coveredUnpriced = false) => ({ total, covered, coveredUnpriced });

test('a coupon takes off a percentage or an amount, never more than what it covers', () => {
  assert.deepEqual(couponForOrder(pct(), order(1330)), { ok: true, discount: 133, rest: false });
  assert.deepEqual(couponForOrder(pct({ maxDiscount: 50 }), order(1330)), { ok: true, discount: 50, rest: false });
  assert.deepEqual(couponForOrder(rs(100), order(1330)), { ok: true, discount: 100, rest: false });
  assert.deepEqual(couponForOrder(rs(100), order(500, 60)), { ok: true, discount: 60, rest: false });
  assert.deepEqual(couponForOrder(pct({ value: 100 }), order(500)), { ok: true, discount: 500, rest: false });
});

test('a coupon is refused below its minimum order or when it covers nothing', () => {
  const low = couponForOrder(rs(100, { minOrder: 500 }), order(450));
  assert.match(low.ok ? '' : low.error, /Rs\. 500 or more\. Add Rs\. 50 more/);
  assert.equal(couponForOrder(rs(100, { minOrder: 500 }), order(500)).ok, true);
  assert.equal(couponForOrder(pct(), order(800, 0)).ok, false);
});

test('items priced on WhatsApp: the rest is noted for staff, within the limit', () => {
  assert.deepEqual(couponForOrder(pct(), order(0, 0, true)), { ok: true, discount: 0, rest: true });
  assert.deepEqual(couponForOrder(rs(100), order(40, 40, true)), { ok: true, discount: 40, rest: true });
  assert.deepEqual(couponForOrder(rs(100), order(400, 400, true)), { ok: true, discount: 100, rest: false });
  assert.match(couponRestNote({ ...rs(100), discount: 40, rest: true }), /up to Rs\. 60 more/);
  assert.match(couponRestNote({ ...pct({ maxDiscount: 200 }), discount: 50, rest: true }), /10% off .*up to Rs\. 150 more/);
  assert.equal(couponRestNote({ ...pct(), discount: 50, rest: false }), '');
});

test('the form: codes are tidied, bad values are refused, dates are Nepal time', () => {
  const ok = { ...EMPTY_COUPON, name: 'Welcome', code: ' welcome 10 ', value: '10', maxDiscount: '200', startsAt: '2027-01-01T00:00' };
  const c = CouponInput.parse(ok);
  assert.equal(c.code, 'WELCOME10');
  assert.equal(c.maxDiscount, 200);
  assert.equal(c.minOrder, null);
  assert.equal(c.startsAt?.toISOString(), '2026-12-31T18:15:00.000Z');
  assert.equal(CouponInput.parse({ ...ok, kind: 'amount' }).maxDiscount, null);
  const refused = (o: object) => CouponInput.safeParse({ ...ok, ...o }).error?.issues[0].message ?? '';
  assert.match(refused({ value: '' }), /Enter the discount/);
  assert.match(refused({ value: '101' }), /at most 100/);
  assert.match(refused({ value: '0' }), /at least 1/);
  assert.match(refused({ value: '7.5' }), /whole number/);
  assert.match(refused({ value: 'ten' }), /as a number/);
  assert.match(refused({ code: 'NO-DASH' }), /letters or numbers/);
  assert.match(refused({ endsAt: '2026-12-31T00:00' }), /end must be after/);
  assert.equal(normalizeCode('a b\tc'), 'ABC');
});

test('status shown to the owner', () => {
  const now = new Date('2027-01-10T00:00:00Z');
  const at = (d: string) => new Date(`2027-01-${d}T00:00:00Z`);
  const base = { active: true, startsAt: null, endsAt: null, maxUses: null };
  assert.equal(couponStatus(base, 5, now), 'on');
  assert.equal(couponStatus({ ...base, active: false }, 0, now), 'off');
  assert.equal(couponStatus({ ...base, startsAt: at('11') }, 0, now), 'scheduled');
  assert.equal(couponStatus({ ...base, endsAt: at('10') }, 0, now), 'ended');
  assert.equal(couponStatus({ ...base, maxUses: 5 }, 5, now), 'gone');
});
