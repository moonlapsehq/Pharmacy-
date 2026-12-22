import { z } from 'zod';

export const MEMBER_STATUSES = [
  { value: 'all', label: 'All accounts' },
  { value: 'active', label: 'Active' },
  { value: 'deactivated', label: 'Deactivated' },
] as const;
export type MemberStatus = (typeof MEMBER_STATUSES)[number]['value'];

export const MEMBER_SESSIONS = [
  { value: 'all', label: 'Any session' },
  { value: 'signed-in', label: 'Signed in (active 30d)' },
  { value: 'expired', label: 'Session expired' },
] as const;
export type MemberSessionFilter = (typeof MEMBER_SESSIONS)[number]['value'];

export const MEMBER_ORDER_FILTERS = [
  { value: 'all', label: 'Any orders' },
  { value: 'pending', label: 'Has pending orders' },
  { value: 'has-orders', label: 'Has placed orders' },
] as const;
export type MemberOrderFilter = (typeof MEMBER_ORDER_FILTERS)[number]['value'];

export const MEMBER_SORTS = [
  { value: 'newest', label: 'Newest joined' },
  { value: 'oldest', label: 'Oldest joined' },
  { value: 'active', label: 'Recently active' },
  { value: 'name', label: 'Name A–Z' },
  { value: 'name-desc', label: 'Name Z–A' },
] as const;
export type MemberSort = (typeof MEMBER_SORTS)[number]['value'];

export const MEMBER_PAGE_SIZES = [25, 50, 100] as const;

const dayParam = z
  .preprocess((v) => (v === '' ? undefined : v), z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional())
  .catch(undefined);

export const MemberListQuery = z
  .object({
    q: z.string().trim().max(100).optional().catch(undefined),
    status: z.enum(MEMBER_STATUSES.map((s) => s.value) as [MemberStatus, ...MemberStatus[]]).catch('all'),
    session: z.enum(MEMBER_SESSIONS.map((s) => s.value) as [MemberSessionFilter, ...MemberSessionFilter[]]).catch('all'),
    orders: z.enum(MEMBER_ORDER_FILTERS.map((s) => s.value) as [MemberOrderFilter, ...MemberOrderFilter[]]).catch('all'),
    from: dayParam,
    to: dayParam,
    sort: z.enum(MEMBER_SORTS.map((s) => s.value) as [MemberSort, ...MemberSort[]]).catch('newest'),
    size: z.coerce
      .number()
      .pipe(z.union(MEMBER_PAGE_SIZES.map((n) => z.literal(n)) as [z.ZodLiteral<25>, z.ZodLiteral<50>, z.ZodLiteral<100>]))
      .catch(25),
    page: z.coerce.number().int().min(1).max(1_000_000).catch(1),
  })
  .transform((f) => (f.from && f.to && f.from > f.to ? { ...f, from: f.to, to: f.from } : f));

export type MemberListQuery = z.output<typeof MemberListQuery>;

/** Builds the /members URL for a set of filters (leaving out default values). */
export function memberListHref(f: Partial<MemberListQuery>) {
  const u = new URLSearchParams();
  if (f.q) u.set('q', f.q);
  if (f.status && f.status !== 'all') u.set('status', f.status);
  if (f.session && f.session !== 'all') u.set('session', f.session);
  if (f.orders && f.orders !== 'all') u.set('orders', f.orders);
  if (f.from) u.set('from', f.from);
  if (f.to) u.set('to', f.to);
  if (f.sort && f.sort !== 'newest') u.set('sort', f.sort);
  if (f.size && f.size !== 25) u.set('size', String(f.size));
  if (f.page && f.page > 1) u.set('page', String(f.page));
  return `/members${u.size ? `?${u}` : ''}`;
}
