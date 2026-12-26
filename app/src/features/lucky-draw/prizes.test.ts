import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { PRIZES, rewardForOrder } from './prizes';

test('the chances add up to 100 and match the database function', () => {
  assert.equal(PRIZES.reduce((n, p) => n + p.chance, 0), 100);
  const sql = readFileSync(new URL('../../../../db/migrations/0016_lucky_draw.sql', import.meta.url), 'utf8');
  let edge = 0;
  for (const p of PRIZES.slice(0, -1)) {
    edge += p.chance;
    assert.match(sql, new RegExp(`when roll < ${edge} then '${p.key}'`), `${p.key} ends at ${edge} in the SQL`);
  }
  assert.match(sql, /else 'free_delivery'/);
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
