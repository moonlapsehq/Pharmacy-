import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { PrizeSettingsInput, prizeLabel, rewardForOrder, wheelPrizes } from './prizes';

const AGREED = { try_again: { chance: 40 }, rs10: { chance: 25, amount: 10 }, rs20: { chance: 15, amount: 20 }, rs50: { chance: 10, amount: 50 }, rs100: { chance: 5, amount: 100 }, free_delivery: { chance: 5 } };

test('the database starts with the agreed prizes, and they pass the dashboard rules', () => {
  const sql = readFileSync(new URL('../../../../db/migrations/0017_lucky_draw_prizes.sql', import.meta.url), 'utf8');
  const def = JSON.parse(sql.match(/default '(\{.*\})'/)![1]);
  assert.deepEqual(def, AGREED);
  assert.equal(PrizeSettingsInput.safeParse(def).success, true);
});

test('prize rules: whole numbers, Rs 1–1,000, chances add to exactly 100', () => {
  const bad = (p: unknown) => PrizeSettingsInput.safeParse(p).success === false;
  assert.ok(bad({ ...AGREED, try_again: { chance: 39 } }), 'adds to 99');
  assert.ok(bad({ ...AGREED, try_again: { chance: 39.5 }, rs100: { chance: 5.5, amount: 100 } }), 'half percent');
  assert.ok(bad({ ...AGREED, rs10: { chance: 25, amount: 0 } }), 'Rs 0');
  assert.ok(bad({ ...AGREED, rs10: { chance: 25, amount: 1001 } }), 'over Rs 1,000');
  assert.ok(bad({ ...AGREED, try_again: { chance: 40, amount: 5 } }), 'amount on Try Again');
  assert.ok(bad({ ...AGREED, rs10: { chance: Number.NaN, amount: 10 } }), 'empty box');
  assert.ok(!bad({ ...AGREED, try_again: { chance: 65 }, rs10: { chance: 0, amount: 1000 } }), '0% and Rs 1,000 are fine');
  assert.match(PrizeSettingsInput.safeParse({ ...AGREED, try_again: { chance: 30 } }).error!.issues[0].message, /exactly 100%/);
});

test('labels follow the amount, and the wheel leaves out 0% prizes without telling the chances', () => {
  assert.equal(prizeLabel('rs10', 15), 'Rs. 15 off');
  assert.equal(prizeLabel('rs100', '1000.00'), 'Rs. 1,000 off');
  assert.equal(prizeLabel('free_delivery', 0), 'Free Delivery');
  assert.equal(prizeLabel('try_again'), 'Try Again');
  const w = wheelPrizes({ ...AGREED, try_again: { chance: 65 }, rs10: { chance: 0, amount: 10 } });
  assert.deepEqual(w.map((p) => p.prize), ['try_again', 'rs20', 'rs50', 'rs100', 'free_delivery']);
  assert.deepEqual(w[1], { prize: 'rs20', amount: 20 });
  assert.ok(!JSON.stringify(w).includes('chance'));
});

test('a money reward comes off the total, capped at the total', () => {
  const o = { hasUnpricedItems: false, fulfillment: 'delivery' };
  assert.deepEqual(rewardForOrder({ prize: 'rs50', amount: 50 }, { ...o, total: 500 }), { apply: true, prize: 'rs50', amount: 50, discount: 50 });
  assert.deepEqual(rewardForOrder({ prize: 'rs100', amount: 100 }, { ...o, total: 60 }), { apply: true, prize: 'rs100', amount: 100, discount: 60 });
  assert.deepEqual(rewardForOrder({ prize: 'rs10', amount: 10 }, { ...o, total: 0 }), { apply: false });
});

test('with prices still to confirm, the reward is used and staff take off the rest', () => {
  assert.deepEqual(rewardForOrder({ prize: 'rs50', amount: 50 }, { total: 0, hasUnpricedItems: true, fulfillment: 'whatsapp' }), { apply: true, prize: 'rs50', amount: 50, discount: 0 });
  assert.deepEqual(rewardForOrder({ prize: 'rs50', amount: 50 }, { total: 30, hasUnpricedItems: true, fulfillment: 'whatsapp' }), { apply: true, prize: 'rs50', amount: 50, discount: 30 });
});

test('Free Delivery applies to delivery orders and is kept on a pickup order', () => {
  assert.deepEqual(rewardForOrder({ prize: 'free_delivery', amount: 0 }, { total: 300, hasUnpricedItems: false, fulfillment: 'delivery' }), { apply: true, prize: 'free_delivery', amount: 0, discount: 0 });
  assert.deepEqual(rewardForOrder({ prize: 'free_delivery', amount: 0 }, { total: 300, hasUnpricedItems: false, fulfillment: 'whatsapp' }).apply, true);
  assert.deepEqual(rewardForOrder({ prize: 'free_delivery', amount: 0 }, { total: 300, hasUnpricedItems: false, fulfillment: 'pickup' }), { apply: false });
});

test('Try Again and unknown prizes never take anything off', () => {
  const o = { total: 500, hasUnpricedItems: false, fulfillment: 'delivery' };
  assert.deepEqual(rewardForOrder({ prize: 'try_again', amount: 0 }, o), { apply: false });
  assert.deepEqual(rewardForOrder({ prize: 'rs1000', amount: 1000 }, o), { apply: false });
});
