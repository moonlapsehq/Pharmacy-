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
