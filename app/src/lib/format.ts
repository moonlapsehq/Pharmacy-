// Display formats, all in Nepal time. Shared by server and browser.
const TZ = 'Asia/Kathmandu';

const dateTime = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const shortDateTime = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const day = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

const toDate = (d: Date | string) => (typeof d === 'string' ? new Date(d) : d);
export const formatDateTime = (d: Date | string) => dateTime.format(toDate(d));
export const formatShortDateTime = (d: Date | string) => shortDateTime.format(toDate(d));
export const formatDay = (d: Date | string) => day.format(toDate(d));

/** "Rs 1,200" (Indian digit grouping), or null for no price. */
export const formatRs = (v: string | number | null) => (v === null || v === '' ? null : `Rs ${Number(v).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`);

/** plural(1, 'product') → "1 product"; plural(3, 'product') → "3 products". */
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** A date as a `datetime-local` value in Nepal time: the way back from nepalToUtc. */
export const utcToNepal = (d: Date) => new Date(d.getTime() + (5 * 60 + 45) * 60_000).toISOString().slice(0, 16);

/** A `datetime-local` value ("2026-12-20T09:00") read as Nepal time (UTC+5:45). Invalid → Invalid Date. */
export function nepalToUtc(local: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local);
  if (!m) return new Date(NaN);
  const [, y, mo, d, h, mi] = m.map(Number);
  return new Date(Date.UTC(y, mo - 1, d, h, mi) - (5 * 60 + 45) * 60_000);
}
