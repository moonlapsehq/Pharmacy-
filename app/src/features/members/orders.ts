import { randomBytes } from 'node:crypto';
import { couponLabel, couponRestNote, type CouponKind } from '@/features/coupons/coupons';
import { prizeLabel } from '@/features/lucky-draw/prizes';
import { memberDiscountPct, type DiscountRules } from '@/features/discounts/rules';

export const ORDER_STATUSES = ['pending', 'approved', 'completed', 'cancelled'] as const;
export type MemberOrderStatus = (typeof ORDER_STATUSES)[number];

export const ORDER_STATUS_LABEL: Record<MemberOrderStatus, string> = {
  pending: 'Pending Confirmation',
  approved: 'Approved',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

export const ORDER_REF_RE = /^JP-[0-9]{8}-[A-Z0-9]{4,8}$/;

/** size: '' (or missing) for a product without sizes. */
export type RequestedOrderItem = { sku: string; qty: number; size?: string };

export type OrderProductRow = {
  id: string;
  sku: string;
  name: string;
  pack: string | null;
  categoryId: string;
  price: string | number | null;
  discountEligible: boolean;
  memberDiscountPct: string | number | null;
  rxRequired: boolean;
  outOfStock?: boolean;
  /** Sizes the customer picks from; price null = the product's price. */
  sizes?: { label: string; price: number | null }[];
};

export type ComputedOrderLine = {
  productId: string;
  sku: string;
  name: string;
  pack: string;
  size: string;
  qty: number;
  unitPrice: number | null;
  discountPct: number;
  lineDiscount: number;
  lineTotal: number | null;
  rxRequired: boolean;
};

export type ComputedOrderTotals = {
  lines: ComputedOrderLine[];
  subtotal: number;
  discountAmount: number;
  total: number;
  hasPricedItems: boolean;
  hasUnpricedItems: boolean;
  hasRxItems: boolean;
};

/** Generates a collision-resistant order reference like JP-20261222-A7K2. */
export function generateOrderRef(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = randomBytes(4);
  let code = '';
  for (let i = 0; i < 4; i++) code += alphabet[bytes[i] % alphabet.length];
  return `JP-${y}${m}${d}-${code}`;
}

/** Merges duplicate SKUs from the client payload while capping each line at 999. */
/** RX-20261224-K7QM: the prescription reference, same shape as an order's. */
export const generateRxRef = (now = new Date()) => generateOrderRef(now).replace(/^JP-/, 'RX-');

export function mergeRequestedItems(items: RequestedOrderItem[]): Required<RequestedOrderItem>[] {
  // One line per product + size: two sizes of the same product stay two lines.
  const map = new Map<string, Required<RequestedOrderItem>>();
  for (const item of items) {
    const sku = item.sku.trim();
    const size = (item.size ?? '').trim();
    const qty = Math.max(1, Math.min(999, Math.floor(item.qty)));
    const key = `${sku}\u0000${size.toLowerCase()}`;
    const line = map.get(key);
    if (line) line.qty = Math.min(999, line.qty + qty);
    else map.set(key, { sku, size, qty });
  }
  return [...map.values()];
}

/**
 * Computes server-verified order lines and totals from published catalog rows and discount rules.
 * Ignores any client-supplied prices or discounts.
 */
export function computeServerOrderLines(
  requested: RequestedOrderItem[],
  dbProducts: OrderProductRow[],
  categoryPctMap: Map<string, string | number | null>,
  rules: DiscountRules
): { ok: true; data: ComputedOrderTotals } | { ok: false; error: string; outOfStock?: true } {
  const merged = mergeRequestedItems(requested);
  if (!merged.length) return { ok: false, error: 'Your cart is empty.' };

  const bySku = new Map(dbProducts.map((p) => [p.sku, p]));
  const lines: ComputedOrderLine[] = [];
  let subtotal = 0;
  let discountAmount = 0;
  let hasPricedItems = false;
  let hasUnpricedItems = false;
  let hasRxItems = false;

  for (const req of merged) {
    const prod = bySku.get(req.sku);
    if (!prod) {
      return { ok: false, error: `Product "${req.sku}" is no longer available.` };
    }
    // Checked here too: the website only learns about it at the next Publish changes.
    if (prod.outOfStock) return { ok: false, outOfStock: true, error: `"${prod.name}" is out of stock right now. Remove it from your cart to order the rest.` };
    // A product with sizes needs one of its sizes; that size's own price wins over the product's.
    const sizes = prod.sizes ?? [];
    const size = sizes.length ? sizes.find((s) => s.label.toLowerCase() === req.size.toLowerCase()) : null;
    if (sizes.length && !req.size) return { ok: false, error: `Choose a size for "${prod.name}".` };
    if (sizes.length && !size) return { ok: false, error: `Size "${req.size}" of "${prod.name}" is no longer available. Choose another size.` };
    const base = size && size.price !== null ? size.price : prod.price;
    const rawPrice = base === null || base === '' ? null : Number(base);
    const sizeLabel = size?.label ?? '';
    const priced = typeof rawPrice === 'number' && Number.isFinite(rawPrice) && rawPrice >= 0;
    const discountPct = memberDiscountPct(prod, categoryPctMap.get(prod.categoryId) ?? null, rules);
    if (prod.rxRequired) hasRxItems = true;

    if (!priced) {
      hasUnpricedItems = true;
      lines.push({
        productId: prod.id,
        sku: prod.sku,
        name: prod.name,
        pack: prod.pack ?? '',
        size: sizeLabel,
        qty: req.qty,
        unitPrice: null,
        discountPct,
        lineDiscount: 0,
        lineTotal: null,
        rxRequired: prod.rxRequired,
      });
      continue;
    }

    hasPricedItems = true;
    const lineSubtotal = rawPrice * req.qty;
    const lineDiscount = discountPct > 0 ? Math.round(lineSubtotal * (discountPct / 100)) : 0;
    const lineTotal = Math.max(0, lineSubtotal - lineDiscount);
    subtotal += lineSubtotal;
    discountAmount += lineDiscount;

    lines.push({
      productId: prod.id,
      sku: prod.sku,
      name: prod.name,
      pack: prod.pack ?? '',
      size: sizeLabel,
      qty: req.qty,
      unitPrice: rawPrice,
      discountPct,
      lineDiscount,
      lineTotal,
      rxRequired: prod.rxRequired,
    });
  }

  return {
    ok: true,
    data: {
      lines,
      subtotal,
      discountAmount,
      total: Math.max(0, subtotal - discountAmount),
      hasPricedItems,
      hasUnpricedItems,
      hasRxItems,
    },
  };
}

/** What a coupon covers on this order: priced lines after the member discount, never prescription or no-discount products. */
export function couponCover(lines: ComputedOrderLine[], dbProducts: OrderProductRow[]) {
  const coveredSkus = new Set(dbProducts.filter((p) => !p.rxRequired && p.discountEligible).map((p) => p.sku));
  const covered = lines.filter((l) => coveredSkus.has(l.sku));
  return { covered: covered.reduce((n, l) => n + (l.lineTotal ?? 0), 0), coveredUnpriced: covered.some((l) => l.lineTotal === null) };
}

export function canTransitionOrderStatus(from: string, to: 'approved' | 'completed' | 'cancelled'): boolean {
  if (from === 'pending') return to === 'approved' || to === 'cancelled';
  if (from === 'approved') return to === 'completed' || to === 'cancelled';
  return false;
}

export type SerializedMemberOrderItem = {
  id: string;
  sku: string;
  name: string;
  pack: string;
  size: string;
  qty: number;
  priced: boolean;
  unitPrice: number | null;
  discountPct: number;
  lineDiscount: number;
  lineTotal: number | null;
  rxRequired: boolean;
};

export type SerializedMemberOrder = {
  id: string;
  orderRef: string;
  status: MemberOrderStatus;
  statusLabel: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  fulfillment: string;
  deliveryAddress: string;
  notes: string;
  subtotal: number;
  discountAmount: number;
  total: number;
  hasPricedItems: boolean;
  hasUnpricedItems: boolean;
  hasRxItems: boolean;
  /** A Lucky Draw reward used on this order; discount is what came off the total. */
  reward: { prize: string; label: string; amount: number; discount: number } | null;
  /** A coupon used on this order. note: what still comes off once WhatsApp prices are known. */
  coupon: { code: string; label: string; discount: number; note: string } | null;
  staffNote: string;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
  items: SerializedMemberOrderItem[];
};

export function serializeMemberOrder(
  order: {
    id: string;
    orderRef: string;
    status: string;
    customerName: string;
    customerEmail: string;
    customerPhone: string;
    fulfillment: string;
    deliveryAddress: string | null;
    notes: string | null;
    subtotal: string | number;
    discountAmount: string | number;
    total: string | number;
    hasUnpricedItems: boolean;
    hasRxItems: boolean;
    rewardPrize?: string | null;
    rewardAmount?: string | number;
    rewardDiscount?: string | number;
    couponCode?: string | null;
    couponKind?: CouponKind | null;
    couponValue?: number | null;
    couponMaxDiscount?: number | null;
    couponDiscount?: string | number;
    couponRest?: boolean;
    staffNote: string | null;
    reviewedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
  },
  items: {
    id: string;
    sku: string;
    name: string;
    pack: string;
    size?: string;
    qty: number;
    unitPrice: string | number | null;
    discountPct: string | number;
    lineDiscount: string | number;
    lineTotal: string | number | null;
    rxRequired: boolean;
  }[]
): SerializedMemberOrder {
  const status = (ORDER_STATUSES.includes(order.status as MemberOrderStatus) ? order.status : 'pending') as MemberOrderStatus;
  const serializedItems = items.map((i) => {
    const unitPrice = i.unitPrice === null ? null : Number(i.unitPrice);
    const lineTotal = i.lineTotal === null ? null : Number(i.lineTotal);
    return {
      id: i.id,
      sku: i.sku,
      name: i.name,
      pack: i.pack,
      size: i.size ?? '',
      qty: i.qty,
      priced: unitPrice !== null,
      unitPrice,
      discountPct: Number(i.discountPct),
      lineDiscount: Number(i.lineDiscount),
      lineTotal,
      rxRequired: i.rxRequired,
    };
  });

  return {
    id: order.id,
    orderRef: order.orderRef,
    status,
    statusLabel: ORDER_STATUS_LABEL[status],
    customerName: order.customerName,
    customerEmail: order.customerEmail,
    customerPhone: order.customerPhone,
    fulfillment: order.fulfillment,
    deliveryAddress: order.deliveryAddress ?? '',
    notes: order.notes ?? '',
    subtotal: Number(order.subtotal),
    discountAmount: Number(order.discountAmount),
    total: Number(order.total),
    hasPricedItems: serializedItems.some((i) => i.priced),
    hasUnpricedItems: order.hasUnpricedItems,
    hasRxItems: order.hasRxItems,
    reward: order.rewardPrize
      ? { prize: order.rewardPrize, label: prizeLabel(order.rewardPrize, order.rewardAmount), amount: Number(order.rewardAmount ?? 0), discount: Number(order.rewardDiscount ?? 0) }
      : null,
    coupon:
      order.couponCode && order.couponKind && order.couponValue
        ? {
            code: order.couponCode,
            label: couponLabel({ kind: order.couponKind, value: order.couponValue }),
            discount: Number(order.couponDiscount ?? 0),
            note: couponRestNote({ kind: order.couponKind, value: order.couponValue, maxDiscount: order.couponMaxDiscount ?? null, discount: Number(order.couponDiscount ?? 0), rest: order.couponRest ?? false }),
          }
        : null,
    staffNote: order.staffNote ?? '',
    reviewedAt: order.reviewedAt ? order.reviewedAt.toISOString() : null,
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
    items: serializedItems,
  };
}
