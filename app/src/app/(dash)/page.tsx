import type { Metadata } from 'next';
import Link from 'next/link';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
    { label: 'Products on the website', value: catalog.live, href: '/products?status=published' },
    { label: 'Hidden drafts', value: catalog.drafts, href: '/products?status=draft' },
    { label: 'Without a price', value: catalog.noPrice, href: '/products?status=no-price' },
    { label: 'Without a photo', value: catalog.noPhoto, href: '/products?status=no-photo' },
  ];

  return (
    <div className="grid max-w-5xl gap-6">
      <header>
        <h1 className="text-2xl font-semibold">Namaste, {me.name.split(' ')[0]}</h1>
        <p className="text-sm text-slate-600">Signed in as {ROLE_LABEL[me.role]}.</p>
      </header>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {tiles.map((t) => (
          <Link key={t.label} href={t.href} className="rounded-xl focus-visible:ring-2 focus-visible:ring-[#0047ab] focus-visible:outline-none">
            <Card className="h-full transition-colors hover:border-[#0047ab]">
              <CardHeader>
                <CardDescription>{t.label}</CardDescription>
                <CardTitle className="text-3xl">{t.value}</CardTitle>
              </CardHeader>
            </Card>
          </Link>
        ))}
      </div>

      {owner && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Card>
            <CardHeader>
              <CardDescription>Staff with full access</CardDescription>
              <CardTitle className="text-3xl">{active}</CardTitle>
            </CardHeader>
            <CardContent className="text-sm">
              <Link href="/staff" className="font-medium text-[#0047ab] hover:underline">
                Manage staff
              </Link>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardDescription>Access links not used yet</CardDescription>
              <CardTitle className="text-3xl">{invites}</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-slate-600">Links expire 48 hours after they are made.</CardContent>
          </Card>
        </div>
      )}

      {owner && activity.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Recent activity</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="grid gap-2 text-sm">
              {activity.map((a) => (
                <li key={a.id} className="flex flex-wrap justify-between gap-x-4">
                  <span>{describe(a)}</span>
                  <span className="text-slate-500">{a.at.toLocaleString('en-GB', { timeZone: 'Asia/Kathmandu' })}</span>
                </li>
              ))}
            </ul>
            <Link href="/activity" className="mt-3 inline-block text-sm font-medium text-[#0047ab] hover:underline">
              See all activity
            </Link>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
