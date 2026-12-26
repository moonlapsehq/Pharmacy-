import type { Metadata } from 'next';
import { PageHeader } from '@/components/layout/page-header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { requireStaff } from '@/features/auth/dal';
import { LuckyDrawSwitch } from '@/features/lucky-draw/components/lucky-draw-switch';
import { SpinList } from '@/features/lucky-draw/components/spin-list';
import { PRIZES } from '@/features/lucky-draw/prizes';
import { luckyDrawEnabled, luckyDrawStats } from '@/features/lucky-draw/queries';
import { formatRs, plural } from '@/lib/format';

export const metadata: Metadata = { title: 'Lucky Draw' };

export default async function LuckyDrawPage() {
  await requireStaff('luckydraw.manage');
  const [enabled, { counts, recent }] = await Promise.all([luckyDrawEnabled(), luckyDrawStats()]);
  const tiles = [
    ['Spins today', counts.today],
    ['Prizes won today', counts.todayWon],
    ['Rewards used today', counts.todayUsed],
    ['Taken off orders, 30 days', formatRs(counts.monthGiven)],
  ] as const;

  return (
    <div className="grid gap-6">
      <PageHeader title="Lucky Draw" description="Signed-in members spin once every 24 hours. The server draws every prize, so nobody can pick or change one, not even staff." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map(([label, value]) => (
          <div key={label} className="rounded-xl border border-border bg-card px-4 py-3">
            <p className="text-xs font-medium text-muted-foreground">{label}</p>
            <p className="num mt-1 text-2xl font-bold text-foreground">{value}</p>
          </div>
        ))}
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Game</CardTitle>
            <CardDescription>A won reward lasts 24 hours and comes off the member&apos;s next order once.</CardDescription>
          </CardHeader>
          <CardContent>
            <LuckyDrawSwitch enabled={enabled} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Prizes and chances</CardTitle>
            <CardDescription>As agreed with the pharmacy. Over many spins, this is how often each comes up.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="divide-y divide-border rounded-lg border border-border text-sm">
              {PRIZES.map((p) => (
                <li key={p.key} className="flex items-center justify-between gap-3 px-3 py-2">
                  <span className="font-medium">{p.label}</span>
                  <span className="num text-muted-foreground">{p.chance}%</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
      <section className="grid gap-3">
        <div>
          <h2 className="text-lg font-semibold text-foreground">Recent spins</h2>
          <p className="text-sm text-muted-foreground">The last 30 days, newest first. {plural(counts.month, 'spin')}, {plural(counts.monthUsed, 'reward')} used.</p>
        </div>
        <SpinList spins={recent} showMember />
      </section>
    </div>
  );
}
