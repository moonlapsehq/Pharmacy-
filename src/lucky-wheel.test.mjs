import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PRIZES, SLOTS, landingAngle, prizeAt, prizeLine, readPrizes, wheelSlices, wheelSvg } from './lucky-wheel.js';

const LISTS = {
  agreed: DEFAULT_PRIZES,
  five: DEFAULT_PRIZES.filter((p) => p.prize !== 'rs10'),
  two: [{ prize: 'try_again', amount: 0 }, { prize: 'rs100', amount: 1000 }],
  one: [{ prize: 'free_delivery', amount: 0 }],
};

test('the wheel always stops on the prize the server drew, from any start, with any jitter, however many slices', () => {
  for (const [name, prizes] of Object.entries(LISTS)) {
    for (const p of prizes) {
      for (const start of [0, 37, 359.5, 1234, -90]) {
        for (const jitter of [-30, -20, 0, 20, 30]) {
          const end = landingAngle(p.prize, start, jitter, prizes);
          assert.equal(prizeAt(end, prizes), p.prize, `${name}: ${p.prize} from ${start} jitter ${jitter}`);
          assert.ok(end - start >= 360 * 5 && end - start < 360 * 6, 'five to six full turns');
        }
      }
    }
  }
  assert.throws(() => landingAngle('rs10', 0, 0, LISTS.five), 'a prize that is off is not on the wheel');
});

test('the wheel keeps its order, leaves out prizes that are off, and shows the amounts the owner set', () => {
  assert.deepEqual(wheelSlices().map((s) => s.prize), SLOTS.map((s) => s.prize));
  assert.deepEqual(wheelSlices(LISTS.five).map((s) => s.prize), ['try_again', 'rs50', 'rs100', 'free_delivery', 'rs20']);
  const svg = wheelSvg([{ prize: 'rs10', amount: 15 }, { prize: 'rs100', amount: 1000 }, { prize: 'try_again', amount: 0 }]);
  assert.match(svg, />15</);
  assert.match(svg, /ld-t-amt--4">1000</);
  assert.equal((svg.match(/<path d="M0 0 L[^"]* A/g) || []).length, 3);
  assert.equal((wheelSvg().match(/<path d="M0 0 L[^"]* A/g) || []).length, 6);
  assert.match(wheelSvg(LISTS.one), /<circle r="96" fill="#15803D"\/>/);
  assert.doesNotMatch(wheelSvg(), /https?:/);
});

test('the page text follows the prizes', () => {
  assert.equal(prizeLine(), 'up to Rs. 100 off or Free Delivery');
  assert.equal(prizeLine(LISTS.two), 'up to Rs. 1,000 off');
  assert.equal(prizeLine(LISTS.one), 'Free Delivery');
  assert.equal(prizeLine([{ prize: 'try_again', amount: 0 }]), '');
});

test('only a clean prize list from the dashboard is used', () => {
  assert.deepEqual(readPrizes(LISTS.two), LISTS.two);
  for (const bad of [null, [], 'x', [{ prize: 'rs10', amount: 0 }], [{ prize: 'rs10', amount: 1001 }], [{ prize: 'rs10', amount: 10.5 }], [{ prize: 'free_delivery', amount: 5 }], [{ prize: 'rs500', amount: 500 }], [{ prize: 'rs10', amount: 10 }, { prize: 'rs10', amount: 10 }], [{ prize: 'rs10', amount: '10' }]]) {
    assert.equal(readPrizes(bad), null, JSON.stringify(bad));
  }
  assert.deepEqual(readPrizes([{ prize: 'rs10', amount: 10, chance: 25 }]), [{ prize: 'rs10', amount: 10 }], 'extra fields are dropped');
});
