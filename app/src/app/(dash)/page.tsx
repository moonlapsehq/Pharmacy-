import type { Metadata } from 'next';
import Link from 'next/link';
import { FileSpreadsheet, ImagePlus, Plus } from 'lucide-react';
import { describe } from '@/lib/activity';
import { catalogCounts } from '@/lib/catalog-queries';
import { requireStaff } from '@/lib/dal';
import { can, ROLE_LABEL } from '@/lib/roles';
import { countPendingInvites, listStaff, recentActivity } from '@/lib/staff-queries';

export const metadata: Metadata = { title: 'Overview' };

export default async function OverviewPage() {
  const me = await requireStaff();
  const owner = can(me.role, 'staff.manage');
  const [staff, invites, activity] = owner ? await Promise.all([listStaff(), countPendingInvites(), recentActivity(6)]) : [[], 0, []];
  const active = staff.filter((s) => !s.banned && s.hasPassword).length;
  const catalog = await catalogCounts();
  const tiles = [
    { label: 'On the website', value: catalog.live, href: '/products?status=published' },
    { label: 'Hidden', value: catalog.drafts, href: '/products?status=draft' },
    { label: 'No price', value: catalog.noPrice, href: '/products?status=no-price' },
    { label: 'No photo', value: catalog.noPhoto, href: '/products?status=no-photo' },
  ];

  const quick = [
    { href: '/products/new', label: 'Add a product', hint: 'Name, price, photos', icon: Plus, show: true },
    { href: '/products/import', label: 'Import from Excel', hint: 'Add or update many at once', icon: FileSpreadsheet, show: can(me.role, 'products.import') },
    { href: '/products?status=no-photo', label: 'Add missing photos', hint: `${catalog.noPhoto} products without one`, icon: ImagePlus, show: catalog.noPhoto > 0 },
  ].filter((q) => q.show);

  return (
    <div className="space-y-6">
      <header>
        <h1 className="display text-[26px] sm:text-[30px]">Namaste, {me.name.trim().split(/\s+/)[0]}</h1>
        <p className="mt-1.5 flex flex-wrap gap-x-3 text-sm text-muted-foreground">
          <span>Jaimini Pharmacy</span>
          <span className="text-ink-2">{ROLE_LABEL[me.role]}</span>
        </p>
      </header>

      {/* Gantabya's stat strip: one sheet, split by hairlines. */}
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border lg:grid-cols-4">
        {tiles.map((t) => (
          <Link key={t.label} href={t.href} className="group min-w-0 bg-card p-4 transition-colors hover:bg-surface-raised focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary sm:p-5">
            <p className="truncate text-sm text-muted-foreground">{t.label}</p>
            <p className="display num mt-2 text-[26px] sm:text-[30px]">{t.value}</p>
            <p className="mt-1 text-xs text-muted-foreground group-hover:text-brand-text">View list →</p>
          </Link>
        ))}
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          {owner ? (
            <section className="overflow-hidden rounded-xl border border-border bg-card">
              <div className="flex items-center justify-between gap-4 border-b border-border px-5 py-4">
                <div>
                  <h2 className="text-base font-semibold">Recent activity</h2>
                  <p className="mt-0.5 text-sm text-muted-foreground">The last changes made in the dashboard</p>
                </div>
                <Link href="/activity" className="shrink-0 text-sm font-semibold text-brand-text hover:underline">
                  See all
                </Link>
              </div>
              {activity.length ? (
                <ul className="divide-y divide-border">
                  {activity.map((a) => (
                    <li key={a.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 px-5 py-3 text-sm">
                      <span className="min-w-0">
                        <span className="font-medium">{a.actorName ?? 'System'}</span> <span className="text-ink-2">· {describe(a)}</span>
                      </span>
                      <span className="num shrink-0 text-xs text-muted-foreground">{a.at.toLocaleString('en-GB', { timeZone: 'Asia/Kathmandu', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="px-5 py-10 text-center text-sm text-muted-foreground">Nothing has changed yet.</p>
              )}
            </section>
          ) : (
            <section className="rounded-xl border border-border bg-card p-6 text-sm">
              <h2 className="text-base font-semibold">What you can do</h2>
              <p className="mt-1 text-ink-2">Add and edit products, prices and photos, and show or hide them on the website.</p>
            </section>
          )}
        </div>

        <div className="space-y-6">
          <section className="space-y-3">
            <h2 className="text-sm font-semibold">Quick actions</h2>
            <div className="grid gap-2">
              {quick.map((q) => (
                <Link key={q.href} href={q.href} className="flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 transition-colors hover:border-border-strong focus-visible:outline-2 focus-visible:outline-primary">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-surface text-brand-text">
                    <q.icon size={18} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">{q.label}</span>
                    <span className="block truncate text-xs text-muted-foreground">{q.hint}</span>
                  </span>
                </Link>
              ))}
            </div>
          </section>

          {owner && (
            <section className="rounded-xl border border-border bg-card p-5">
              <h2 className="text-sm font-semibold">Team</h2>
              <dl className="mt-3 grid grid-cols-2 gap-4">
                <div>
                  <dt className="text-xs text-muted-foreground">Staff with access</dt>
                  <dd className="display num mt-1 text-[26px]">{active}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Unused access links</dt>
                  <dd className="display num mt-1 text-[26px]">{invites}</dd>
                </div>
              </dl>
              <Link href="/staff" className="mt-3 inline-block text-sm font-semibold text-brand-text hover:underline">
                Manage staff
              </Link>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
