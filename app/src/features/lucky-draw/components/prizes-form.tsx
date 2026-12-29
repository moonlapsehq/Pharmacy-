'use client';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAction } from '@/hooks/use-action';
import { saveLuckyDrawPrizes } from '../actions';
import { MAX_PRIZE_RS, PRIZES, PrizeSettingsInput, prizeLabel, type PrizeKey, type PrizeSettings } from '../prizes';

type Row = { chance: string; amount: string };
const toRows = (p: PrizeSettings) =>
  Object.fromEntries(PRIZES.map((x) => [x.key, { chance: String(p[x.key].chance), amount: String(p[x.key].amount ?? '') }])) as Record<PrizeKey, Row>;
const num = (s: string) => (s.trim() === '' ? NaN : Number(s));

/** Owner only: each prize's chance in whole %, and the money prizes' amounts. Must add up to 100%. */
export function PrizesForm({ prizes }: { prizes: PrizeSettings }) {
  const [rows, setRows] = useState(() => toRows(prizes));
  const [error, setError] = useState('');
  const { pending, run } = useAction();
  const saved = toRows(prizes);
  const changed = JSON.stringify(rows) !== JSON.stringify(saved);
  const total = PRIZES.reduce((n, x) => n + (Number.isFinite(num(rows[x.key].chance)) ? num(rows[x.key].chance) : 0), 0);
  const set = (k: PrizeKey, f: keyof Row, v: string) => {
    setError('');
    setRows((r) => ({ ...r, [k]: { ...r[k], [f]: v } }));
  };

  function save(e: React.FormEvent) {
    e.preventDefault();
    const input = Object.fromEntries(
      PRIZES.map((x) => [x.key, x.money ? { chance: num(rows[x.key].chance), amount: num(rows[x.key].amount) } : { chance: num(rows[x.key].chance) }])
    );
    const parsed = PrizeSettingsInput.safeParse(input);
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? 'Check the prizes.');
    run(() => saveLuckyDrawPrizes(parsed.data), { success: 'Prizes saved. They count from the next spin.', onError: setError });
  }

  return (
    <form onSubmit={save} className="grid gap-3">
      <ul className="divide-y divide-border rounded-lg border border-border text-sm">
        {PRIZES.map((x) => {
          const r = rows[x.key];
          const off = num(r.chance) === 0;
          return (
            <li key={x.key} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2">
              <span className={`min-w-28 flex-1 font-medium ${off ? 'text-muted-foreground' : ''}`}>
                {prizeLabel(x.key, Number.isFinite(num(r.amount)) ? num(r.amount) : 0)}
                {off && <span className="ml-2 text-xs font-normal">not on the wheel</span>}
              </span>
              {x.money && (
                <label className="flex items-center gap-1.5">
                  <span className="text-xs text-muted-foreground">Rs</span>
                  <Input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={MAX_PRIZE_RS}
                    step={1}
                    required
                    value={r.amount}
                    onChange={(e) => set(x.key, 'amount', e.target.value)}
                    aria-label={`${x.name}: amount in rupees`}
                    className="num h-8 w-20 text-right"
                  />
                </label>
              )}
              <label className="flex items-center gap-1.5">
                <Input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={100}
                  step={1}
                  required
                  value={r.chance}
                  onChange={(e) => set(x.key, 'chance', e.target.value)}
                  aria-label={`${x.name}: chance in percent`}
                  className="num h-8 w-16 text-right"
                />
                <span className="text-xs text-muted-foreground">%</span>
              </label>
            </li>
          );
        })}
      </ul>
      <p className={`num text-sm font-medium ${total === 100 ? 'text-muted-foreground' : 'text-out'}`} aria-live="polite">
        Total {total}%{total === 100 ? '' : `: the chances must add up to exactly 100%.`}
      </p>
      {error && (
        <p role="alert" className="text-sm text-out">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending || !changed || total !== 100} aria-busy={pending}>
          Save prizes
        </Button>
        {changed && (
          <Button type="button" variant="outline" disabled={pending} onClick={() => {
              setRows(saved);
              setError('');
            }}>
            Undo changes
          </Button>
        )}
      </div>
    </form>
  );
}
