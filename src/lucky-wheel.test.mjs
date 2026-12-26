import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SLICES, landingAngle, prizeAt, wheelSvg } from './lucky-wheel.js';

test('the wheel always stops on the prize the server drew, from any start, with any jitter', () => {
  for (const s of SLICES) {
    for (const start of [0, 37, 359.5, 1234, -90]) {
      for (const jitter of [-30, -20, 0, 20, 30]) {
        const end = landingAngle(s.prize, start, jitter);
        assert.equal(prizeAt(end), s.prize, `${s.prize} from ${start} jitter ${jitter}`);
        assert.ok(end - start >= 360 * 5 && end - start < 360 * 6, 'five to six full turns');
      }
    }
  }
  assert.throws(() => landingAngle('rs1000', 0));
});

test("the page's chances match the dashboard's prize table", () => {
  const ts = readFileSync(new URL('../app/src/features/lucky-draw/prizes.ts', import.meta.url), 'utf8');
  assert.equal(SLICES.reduce((n, s) => n + s.chance, 0), 100);
  for (const s of SLICES) assert.match(ts, new RegExp(`key: '${s.prize}', label: '${s.label.replace('.', '\\.')}', chance: ${s.chance},`));
});

test('the wheel has six slices and no outside links', () => {
  const svg = wheelSvg();
  assert.equal((svg.match(/<path d="M0 0 L[^"]* A/g) || []).length, 6);
  assert.doesNotMatch(svg, /https?:/);
});
