// The Lucky Draw wheel: equal slices, clockwise from the top. Shared by build.mjs (draws the wheel
// into the pages) and lucky-draw.js (redraws it from the spin API, then turns it to the prize the
// server drew). Which prizes are on the wheel and their amounts are set by the owner in the
// dashboard; the chances are never sent here. The database draws the prize
// (db/migrations/0017_lucky_draw_prizes.sql).

/** Every prize's place and look on the wheel. A prize switched off (0%) is left out. */
export const SLOTS = [
  { prize: 'rs10', fill: '#0047AB', ink: '#FFFFFF' },
  { prize: 'try_again', icon: 'i-refresh', top: 'TRY', bottom: 'AGAIN', fill: '#F0F5FC', ink: '#5D6679' },
  { prize: 'rs50', fill: '#003580', ink: '#FFFFFF' },
  { prize: 'rs100', fill: '#F5B400', ink: '#172033' },
  { prize: 'free_delivery', icon: 'i-truck', top: 'FREE', bottom: 'DELIVERY', fill: '#15803D', ink: '#FFFFFF' },
  { prize: 'rs20', fill: '#E6EFFC', ink: '#0047AB' },
];

/** The agreed prizes, used when the dashboard's list is missing (a build without the dashboard). */
export const DEFAULT_PRIZES = [
  { prize: 'try_again', amount: 0 },
  { prize: 'rs10', amount: 10 },
  { prize: 'rs20', amount: 20 },
  { prize: 'rs50', amount: 50 },
  { prize: 'rs100', amount: 100 },
  { prize: 'free_delivery', amount: 0 },
];

const isMoney = (prize) => prize.startsWith('rs');

/** A prize list from the dashboard or the spin API, or null when it isn't one. */
export function readPrizes(list) {
  if (!Array.isArray(list) || !list.length) return null;
  const seen = new Set();
  for (const p of list) {
    const slot = SLOTS.find((s) => s.prize === p?.prize);
    if (!slot || seen.has(p.prize) || !Number.isInteger(p.amount)) return null;
    if (isMoney(p.prize) ? p.amount < 1 || p.amount > 1000 : p.amount !== 0) return null;
    seen.add(p.prize);
  }
  return list.map((p) => ({ prize: p.prize, amount: p.amount }));
}

/** The slices to draw, in wheel order, each money prize with its amount. */
export function wheelSlices(prizes = DEFAULT_PRIZES) {
  const amount = new Map(prizes.map((p) => [p.prize, p.amount]));
  return SLOTS.filter((s) => amount.has(s.prize)).map((s) => (isMoney(s.prize) ? { ...s, amount: String(amount.get(s.prize)) } : s));
}

/** "up to Rs. 100 off or Free Delivery", for the page texts; '' when only Try Again is on. */
export function prizeLine(prizes = DEFAULT_PRIZES) {
  const top = Math.max(0, ...prizes.filter((p) => isMoney(p.prize)).map((p) => p.amount));
  const money = top ? `up to Rs. ${top.toLocaleString('en-IN')} off` : '';
  const free = prizes.some((p) => p.prize === 'free_delivery') ? 'Free Delivery' : '';
  return [money, free].filter(Boolean).join(' or ');
}

const pt = (r, deg) => {
  const a = (deg * Math.PI) / 180;
  return `${(r * Math.sin(a)).toFixed(2)} ${(-r * Math.cos(a)).toFixed(2)}`;
};
const AMT = (s) => (s.length > 3 ? ' ld-t-amt--4' : s.length > 2 ? ' ld-t-amt--3' : '');

/** The wheel as an inline SVG (decorative: the page says the same in words). */
export function wheelSvg(prizes = DEFAULT_PRIZES) {
  const R = 96;
  const list = wheelSlices(prizes);
  const step = 360 / list.length;
  const slices = list.map((s, i) => {
    const c = i * step;
    const shape = list.length === 1 ? `<circle r="${R}" fill="${s.fill}"/>` : `<path d="M0 0 L${pt(R, c - step / 2)} A${R} ${R} 0 ${step > 180 ? 1 : 0} 1 ${pt(R, c + step / 2)} Z" fill="${s.fill}"/>`;
    const body = s.amount
      ? `<text y="-79" class="ld-t-rs">Rs</text><text y="-56" class="ld-t-amt${AMT(s.amount)}">${s.amount}</text><text y="-42" class="ld-t-sub">OFF</text>`
      : `<use href="#${s.icon}" x="-9" y="-88" width="18" height="18"/><text y="-56" class="ld-t-word">${s.top}</text><text y="-45" class="ld-t-sub">${s.bottom}</text>`;
    return `${shape}<g transform="rotate(${c})" fill="${s.ink}" color="${s.ink}">${body}</g>`;
  }).join('');
  const bulbs = Array.from({ length: 18 }, (_, i) => {
    const [x, y] = pt(102, i * 20).split(' ');
    return `<circle cx="${x}" cy="${y}" r="2.6" class="ld-bulb${i % 2 ? ' ld-bulb--b' : ''}"/>`;
  }).join('');
  const lines = list.length > 1 ? list.map((_, i) => `<path d="M0 0 L${pt(R, i * step - step / 2)}"/>`).join('') : '';
  return `<svg class="ld-wheel" viewBox="-110 -110 220 220" aria-hidden="true" focusable="false">
    <circle r="109" fill="#002A66"/>
    <circle r="98" fill="#FFFFFF"/>
    ${slices}
    <g stroke="#FFFFFF" stroke-width="1.6">${lines}</g>
    ${bulbs}
    <circle r="27" fill="#FFFFFF"/>
    <circle r="27" fill="none" stroke="#002A66" stroke-opacity=".12" stroke-width="3"/>
  </svg>`;
}

/**
 * The wheel's next rotation (degrees) to land the pointer on `prize`: at least five full turns
 * from `current`, `jitter` degrees off the slice centre so it doesn't always stop dead-centre.
 */
export function landingAngle(prize, current, jitter = 0, prizes = DEFAULT_PRIZES) {
  const list = wheelSlices(prizes);
  const step = 360 / list.length;
  const i = list.findIndex((s) => s.prize === prize);
  if (i < 0) throw new Error(`unknown prize ${prize}`);
  const j = Math.max(-step / 2 + 4, Math.min(step / 2 - 4, jitter));
  const want = -(i * step + j);
  const delta = (((want - current) % 360) + 360) % 360;
  return current + 360 * 5 + delta;
}

/** Which prize sits under the top pointer at this rotation (for the tests). */
export function prizeAt(rotation, prizes = DEFAULT_PRIZES) {
  const list = wheelSlices(prizes);
  const step = 360 / list.length;
  const top = ((((-rotation % 360) + 360) % 360) + step / 2) % 360;
  return list[Math.floor(top / step)].prize;
}
