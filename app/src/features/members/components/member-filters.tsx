'use client';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { fieldCls } from '@/lib/ui';
import { MEMBER_ORDER_FILTERS, MEMBER_PAGE_SIZES, MEMBER_SESSIONS, MEMBER_SORTS, MEMBER_STATUSES, memberListHref, type MemberListQuery } from '../schema';

const sel = `${fieldCls} h-10 w-full`;
const lbl = 'grid gap-1 text-xs font-medium text-muted-foreground';

/**
 * Search, filters and sorting for the Members list. Plain GET form so filters live in the URL
 * and Back/bookmarking works seamlessly.
 */
export function MemberFilters({ query }: { query: MemberListQuery }) {
  const filtered = memberListHref({ ...query, page: 1 }) !== '/members';

  return (
    <form className="grid gap-3 rounded-xl border border-border bg-card p-3" role="search" action="/members">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))]">
        <label className={`${lbl} sm:col-span-2 lg:col-span-1`}>
          Search
          <input name="q" defaultValue={query.q} placeholder="Name, email, phone or address" aria-label="Search members" className={sel} />
        </label>
        <label className={lbl}>
          Account status
          <select name="status" defaultValue={query.status} aria-label="Account status" className={sel}>
            {MEMBER_STATUSES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
        <label className={lbl}>
          Session status
          <select name="session" defaultValue={query.session} aria-label="Session status" className={sel}>
            {MEMBER_SESSIONS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
        <label className={lbl}>
          Orders
          <select name="orders" defaultValue={query.orders} aria-label="Orders" className={sel}>
            {MEMBER_ORDER_FILTERS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,0.7fr)_auto]">
        <fieldset className={`${lbl} col-span-2 xl:col-span-1`}>
          <legend className="mb-1">Joined date</legend>
          <span className="flex flex-wrap items-center gap-2">
            <input name="from" type="date" defaultValue={query.from ?? ''} aria-label="Joined from" className={`${sel} min-w-36 flex-1`} />
            <span aria-hidden="true">–</span>
            <input name="to" type="date" defaultValue={query.to ?? ''} aria-label="Joined to" className={`${sel} min-w-36 flex-1`} />
          </span>
        </fieldset>
        <label className={lbl}>
          Sort by
          <select name="sort" defaultValue={query.sort} aria-label="Sort by" className={sel}>
            {MEMBER_SORTS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
        <label className={lbl}>
          Per page
          <select name="size" defaultValue={String(query.size)} aria-label="Per page" className={sel}>
            {MEMBER_PAGE_SIZES.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <div className="col-span-2 flex items-end gap-2 md:col-span-1">
          <Button type="submit" className="h-10 flex-1">
            Apply
          </Button>
          {filtered && (
            <Button variant="outline" className="h-10" nativeButton={false} render={<Link href="/members" />}>
              Clear
            </Button>
          )}
        </div>
      </div>
    </form>
  );
}
