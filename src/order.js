// Pure order calculation, duplicate-safe reference generation, and WhatsApp payload formatting.
import { DISCOUNT_CONFIG, SITE } from '../data.js';

// --- Sizes (S, M, L, 100 ml ...) ---
const productSizes = (p) => (Array.isArray(p?.sizes) ? p.sizes : []);
export const hasSizes = (p) => productSizes(p).length > 0;
/**
 * The product as bought in one size: that size's own price and MRP, or the product's. null when the
 * product has sizes and `label` isn't one of them. A product without sizes ignores `label`.
 */
export function withSize(p, label = '') {
  const sizes = productSizes(p);
  if (!sizes.length) return { ...p, size: '' };
  const want = String(label ?? '').trim().toLowerCase();
  const s = want ? sizes.find((x) => x.label.toLowerCase() === want) : null;
  return s ? { ...p, size: s.label, price: s.price ?? p.price, mrp: s.mrp ?? p.mrp } : null;
}
/** Before a size is picked: the lowest price (with that size's MRP), and whether the sizes cost different amounts ("From Rs. X"). */
export function sizePriceRange(p) {
  const sizes = productSizes(p).map((s) => ({ price: s.price ?? p.price, mrp: s.mrp ?? p.mrp ?? null }));
  const known = sizes.filter((x) => typeof x.price === 'number');
  if (!known.length) return { price: null, mrp: null, from: false };
  const low = known.reduce((a, b) => (b.price < a.price ? b : a));
  return { price: low.price, mrp: low.mrp, from: new Set(sizes.map((s) => s.price)).size > 1 };
}
/** A cart line's identity: two sizes of one product are two lines. SKUs never contain "|". */
export const cartKey = (i) => (i.size ? `${i.sku}|${i.size}` : i.sku);
/** "Knee Brace (Size: M)" in the cart, the WhatsApp message and orders. */
export const nameWithSize = (l) => (l.size ? `${l.name} (Size: ${l.size})` : l.name);

export const pctLabel = (rate) => `${+(rate * 100).toFixed(2)}%`;
export const money = (n) => 'Rs. ' + Math.round(Number(n) || 0).toLocaleString('en-IN');

// A product from the dashboard carries its own rate (product, category, standard and Rx rules already applied).
// The sample catalog has none, so the rules in DISCOUNT_CONFIG decide.
export function memberRate(item, discountConfig = DISCOUNT_CONFIG) {
  if (!discountConfig?.enabled || !item) return 0;
  if (typeof item.memberDiscountPct === 'number') return Math.min(100, Math.max(0, item.memberDiscountPct)) / 100;
  return sampleEligible(item, discountConfig) ? Number(discountConfig.rate) || 0 : 0;
}

export const isItemDiscountEligible = (item, discountConfig = DISCOUNT_CONFIG) => memberRate(item, discountConfig) > 0;

function sampleEligible(item, discountConfig) {
  if (!item || item.discountEligible === false) return false;
  if (discountConfig.excludeRx && item.rxRequired) return false;
  if (Array.isArray(discountConfig.excludedCategories) && discountConfig.excludedCategories.includes(item.category)) {
    return false;
  }
  return true;
}

export function calculateTotals(items, { isMember = false, discountConfig = DISCOUNT_CONFIG } = {}) {
  let subtotal = 0;
  let eligibleSubtotal = 0;
  let excludedSubtotal = 0;
  let hasRxItems = false;
  let hasExcludedItems = false;
  let hasPricedItems = false;
  let hasUnpricedItems = false;

  const lines = (items || []).map((item) => {
    const qty = Math.max(1, Math.floor(Number(item.qty) || 1));
    const priced = typeof item.price === 'number' && Number.isFinite(item.price) && item.price >= 0;
    const rate = memberRate(item, discountConfig);
    const eligible = rate > 0;
    if (item.rxRequired) hasRxItems = true;

    if (!priced) {
      hasUnpricedItems = true;
      if (!eligible) hasExcludedItems = true;
      return {
        ...item,
        qty,
        priced: false,
        unitPrice: null,
        lineTotal: null,
        eligible,
        rate,
        lineDiscount: 0,
        finalLineTotal: null,
      };
    }

    hasPricedItems = true;
    const unitPrice = item.price;
    const lineTotal = unitPrice * qty;
    // Single-pass percentage discount per eligible line; never applied twice.
    const lineDiscount = isMember && eligible ? Math.round(lineTotal * rate) : 0;
    const finalLineTotal = lineTotal - lineDiscount;

    subtotal += lineTotal;
    if (eligible) {
      eligibleSubtotal += lineTotal;
    } else {
      excludedSubtotal += lineTotal;
      hasExcludedItems = true;
    }

    return {
      ...item,
      qty,
      priced: true,
      unitPrice,
      lineTotal,
      eligible,
      rate,
      lineDiscount,
      finalLineTotal,
    };
  });

  const discountAmount = lines.reduce((sum, l) => sum + l.lineDiscount, 0);
  // One percentage to show when every discounted line has the same rate; null when they differ.
  const rates = [...new Set(lines.filter((l) => l.lineDiscount > 0).map((l) => l.rate))];
  const discountRate = !isMember ? 0 : rates.length > 1 ? null : (rates[0] ?? 0);
  const total = Math.max(0, subtotal - discountAmount);

  return {
    subtotal,
    eligibleSubtotal,
    excludedSubtotal,
    discountRate,
    discountAmount,
    total,
    hasRxItems,
    hasExcludedItems,
    hasPricedItems,
    hasUnpricedItems,
    lines,
  };
}

export function cartFingerprint(items, isMember, fulfillment = 'delivery', coupon = '') {
  const parts = (items || [])
    .map((i) => `${cartKey(i)}:${Math.max(1, Math.floor(Number(i.qty) || 1))}`)
    .sort()
    .join('|');
  return `${parts}#m=${isMember ? 1 : 0}#f=${fulfillment}${coupon ? `#c=${coupon}` : ''}`;
}

export function stableOrderRef(fingerprint, existingSession = null, now = new Date()) {
  if (
    existingSession &&
    existingSession.fingerprint === fingerprint &&
    typeof existingSession.orderRef === 'string' &&
    existingSession.orderRef.startsWith('JP-')
  ) {
    return {
      orderRef: existingSession.orderRef,
      fingerprint,
      reused: true,
    };
  }
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  let hash = 5381;
  for (let i = 0; i < fingerprint.length; i += 1) {
    hash = ((hash << 5) + hash + fingerprint.charCodeAt(i)) >>> 0;
  }
  const timeSalt = String(now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds()).padStart(5, '0').slice(-2);
  const code = String((hash % 9000) + 1000).slice(0, 2) + timeSalt;
  return {
    orderRef: `JP-${y}${m}${d}-${code}`,
    fingerprint,
    reused: false,
  };
}

/**
 * What a waiting Lucky Draw reward would take off this cart. Only a preview: the server applies
 * the reward itself when the order is saved (app/src/features/lucky-draw/prizes.ts, same rule).
 */
export function rewardPreview(reward, totals, fulfillment = 'whatsapp') {
  if (!reward || reward.state !== 'waiting') return null;
  if (reward.prize === 'free_delivery') return fulfillment === 'pickup' ? null : { prize: reward.prize, label: reward.label, amount: 0, discount: 0 };
  const amount = Math.max(0, Number(reward.amount) || 0);
  const discount = Math.round(Math.min(amount, Math.max(0, totals.total)) * 100) / 100;
  if (discount <= 0 && !totals.hasUnpricedItems) return null;
  return { prize: reward.prize, label: reward.label, amount, discount };
}

/** "10% off" or "Rs. 100 off". */
export const couponLabel = (c) => (c.kind === 'percent' ? `${c.value}% off` : `${money(c.value)} off`);

/**
 * What an entered coupon would take off this cart. Only a preview: the server checks the coupon
 * and works out the discount itself (app/src/features/coupons/coupons.ts, same rule).
 */
export function couponPreview(c, totals) {
  if (c.minOrder && totals.total < c.minOrder) {
    return { ok: false, error: `This coupon needs an order of ${money(c.minOrder)} or more. Add ${money(Math.ceil(c.minOrder - totals.total))} more to use it.` };
  }
  const covered = totals.lines.filter((l) => !l.rxRequired && l.discountEligible !== false);
  const base = covered.reduce((n, l) => n + (l.finalLineTotal ?? 0), 0);
  const unpriced = covered.some((l) => !l.priced);
  if (base <= 0 && !unpriced) {
    return { ok: false, error: 'This coupon does not cover the items in your cart (prescription medicines and products without a discount are not included).' };
  }
  const limit = c.kind === 'percent' ? (c.maxDiscount ?? Infinity) : c.value;
  const full = c.kind === 'percent' ? Math.min(Math.round((base * c.value) / 100), limit) : c.value;
  const discount = Math.round(Math.min(full, base) * 100) / 100;
  return { ok: true, code: c.code, label: couponLabel(c), discount, rest: unpriced && discount < limit };
}

/** WhatsApp lines for a coupon. `note`: what still comes off once prices are confirmed. */
function couponLines(c) {
  if (!c) return [];
  return [`Coupon ${c.code} (${c.label}): -${money(c.discount)}`, ...(c.note ? [`(${c.note})`] : [])];
}

/** WhatsApp lines for a reward the server applied to the order. */
function rewardLines(reward) {
  if (!reward) return [];
  if (reward.prize === 'free_delivery') return ['Lucky Draw Reward: Free Delivery (no delivery charge)'];
  const out = [`Lucky Draw Reward (${reward.label}): -${money(reward.discount)}`];
  const rest = reward.amount - reward.discount;
  if (rest > 0) out.push(`(Please take the remaining ${money(rest)} off the confirmed price.)`);
  return out;
}

export function buildWhatsAppMessage({
  orderRef,
  customer = null,
  totals,
  isMember = false,
  rxSummary = null,
  reward = null,
  coupon = null,
}) {
  // Only a reward the server saved on a member's order counts.
  const won = isMember && reward ? reward : null;
  const used = isMember && coupon ? coupon : null;
  const finalTotal = totals.total - (won?.discount || 0) - (used?.discount || 0);
  const offLines = [...couponLines(used), ...rewardLines(won)];
  const itemLines = totals.lines.map((l, idx) => {
    const tags = [];
    if (l.rxRequired) tags.push('Rx Required');
    else if (isMember && !l.eligible) tags.push('Discount Excluded');
    const tagText = tags.length ? ` [${tags.join(', ')}]` : '';
    if (l.priced === false) {
      return `${idx + 1}. ${nameWithSize(l)} (${l.pack}) x ${l.qty} — Price to be confirmed${tagText}`;
    }
    return `${idx + 1}. ${nameWithSize(l)} (${l.pack}) x ${l.qty} @ ${money(l.unitPrice)} = ${money(l.lineTotal)}${tagText}`;
  });

  const lines = [
    `Namaste ${SITE.titleCaseName} (${SITE.nepaliName}),`,
    'I would like to place an order from your website:',
    '',
    `Customer Type: ${isMember ? 'Member' : 'Non-Member (Guest)'}`,
    `Order Reference: #${orderRef}`,
    'Order Status: Pending Confirmation',
    '',
  ];

  if (isMember) {
    const name = (customer?.name || '').trim() || 'Member';
    const email = (customer?.email || '').trim();
    const mobile = (customer?.mobile || customer?.phone || '').trim() || 'Not provided';
    const fulfillmentRaw = customer?.fulfillment;
    const addressRaw = (customer?.address || '').trim();

    lines.push('Member Details:');
    lines.push(`- Name: ${name}`);
    if (email) lines.push(`- Email: ${email}`);
    lines.push(`- Mobile: ${mobile}`);
    if (fulfillmentRaw === 'pickup') {
      lines.push('- Fulfillment: Store Pickup (Birauta, Pokhara-17)');
      lines.push('- Delivery Address: Store Pickup at Jaimini Pharmacy, Urban Health Centre Chowk, Birauta, Pokhara-17');
    } else if (fulfillmentRaw === 'delivery') {
      lines.push('- Fulfillment: Home Delivery');
      if (addressRaw) lines.push(`- Delivery Address: ${addressRaw}`);
    } else if (addressRaw) {
      lines.push(`- Delivery Address: ${addressRaw}`);
    }
    lines.push('');
  }

  lines.push('Order Items:');
  lines.push(...itemLines);
  lines.push('');

  if (totals.hasUnpricedItems && !totals.hasPricedItems) {
    lines.push(
      isMember
        ? 'Total: Price to be confirmed on WhatsApp (member discount applies on eligible items)'
        : 'Total: Price to be confirmed on WhatsApp'
    );
    lines.push(...offLines);
  } else if (totals.hasUnpricedItems && totals.hasPricedItems) {
    if (isMember) {
      lines.push(`Priced Items Subtotal: ${money(totals.subtotal)}`);
      if (totals.discountAmount > 0) {
        lines.push(
          totals.discountRate === null
            ? `Member Discount: -${money(totals.discountAmount)}`
            : `Member Discount (${pctLabel(totals.discountRate)} on eligible items): -${money(totals.discountAmount)}`
        );
      } else if (totals.hasExcludedItems) {
        lines.push('Member Discount: Rs. 0 (selected items are excluded under pharmacy compliance rules)');
      }
      lines.push(...offLines);
      lines.push(`Priced Items Total: ${money(finalTotal)} (+ price of unpriced item(s) to be confirmed on WhatsApp)`);
    } else {
      lines.push(`Priced Items Total: ${money(totals.total)} (+ price of unpriced item(s) to be confirmed on WhatsApp)`);
    }
  } else if (isMember) {
    lines.push(`Subtotal: ${money(totals.subtotal)}`);
    if (totals.discountAmount > 0) {
      lines.push(
        totals.discountRate === null
          ? `Member Discount: -${money(totals.discountAmount)}`
          : `Member Discount (${pctLabel(totals.discountRate)} on eligible items): -${money(totals.discountAmount)}`
      );
    } else if (totals.hasExcludedItems) {
      lines.push('Member Discount: Rs. 0 (selected items are excluded under pharmacy compliance rules)');
    }
    lines.push(...offLines);
    lines.push(`Final Order Total: ${money(finalTotal)}`);
  } else {
    lines.push(`Total: ${money(totals.total)}`);
  }

  // Never include any public prescription URL in WhatsApp messages.
  if (rxSummary && rxSummary.fileCount > 0) {
    lines.push('');
    lines.push(
      `Prescription Uploaded: Yes (${rxSummary.fileCount} file(s) attached privately under Order Ref #${orderRef} — please review in the Pharmacy Admin Dashboard).`
    );
  } else if (totals.hasRxItems) {
    lines.push('');
    lines.push('Prescription Note: Cart contains prescription-required item(s). I will provide a valid doctor prescription for verification.');
  }

  const notes = isMember ? (customer?.notes || '').trim() : '';
  if (notes) {
    lines.push('');
    lines.push(`Additional Notes: ${notes}`);
  }

  lines.push('');
  lines.push('Note: This order is Pending Confirmation until verified by Jaimini Pharmacy.');

  return lines.join('\n');
}

export function whatsAppUrl(message) {
  return `https://wa.me/${SITE.whatsapp}?text=${encodeURIComponent(message)}`;
}
