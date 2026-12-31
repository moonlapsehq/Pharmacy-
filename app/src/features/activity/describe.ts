import { PRIZES, prizeLabel } from '@/features/lucky-draw/prizes';

// Turns raw audit rows into plain sentences. Never shows secrets (token hashes etc.).
const HIDDEN = new Set(['updated_at', 'created_at', 'token_hash', 'id', 'slug', 'category_id', 'subcategory_id', 'discount_eligible', 'member_discount_pct', 'image_path']);
const FIELD: Record<string, string> = { banned: 'deactivated', email_verified: 'email verified', short_desc: 'description', usage: 'highlights', is_public: 'shown on the website', first_order_only: 'first-time customers only' };

type Row = { action: string; tableName: string | null; before: unknown; after: unknown; subjectName: string | null };

const pct = (v: unknown) => `${Number(v)}%`;
// A product's or category's member discount in words: none / standard / 12%.
const discount = (r: Record<string, unknown>) => (r.discount_eligible === false ? 'none' : r.member_discount_pct == null ? 'standard' : pct(r.member_discount_pct));

function changes(before: Record<string, unknown> | null, after: Record<string, unknown> | null) {
  if (!before || !after) return [];
  const out = Object.keys(after)
    .filter((k) => !HIDDEN.has(k) && JSON.stringify(before[k]) !== JSON.stringify(after[k]))
    .map((k) => `${FIELD[k] ?? k.replace(/_/g, ' ')}: ${String(before[k] ?? '—')} → ${String(after[k] ?? '—')}`);
  if ('member_discount_pct' in after && discount(before) !== discount(after)) out.push(`member discount: ${discount(before)} → ${discount(after)}`);
  if ('image_path' in after && before.image_path !== after.image_path) out.push(!after.image_path ? 'removed the photo' : before.image_path ? 'replaced the photo' : 'added a photo');
  return out;
}

export function describe(r: Row): string {
  const who = r.subjectName ?? 'someone';
  const before = r.before as Record<string, unknown> | null;
  const after = r.after as Record<string, unknown> | null;
  if (r.tableName === 'users') {
    if (r.action === 'INSERT') return `Added ${who} as ${String(after?.role)}`;
    if (r.action === 'DELETE') return `Removed ${who}`;
    const c = changes(before, after);
    return c.length ? `Changed ${who}: ${c.join(', ')}` : `Updated ${who}`;
  }
  if (r.tableName === 'staff_invites') {
    if (r.action === 'INSERT') return `Created an access link for ${who}`;
    if (after?.used_at && !before?.used_at) return `Access link for ${who} used or cancelled`;
    return `Updated an access link for ${who}`;
  }
  if (r.tableName === 'blog_posts') return describePost(r.action, before, after);
  if (r.tableName === 'banner_slides') return describeBanner(before, after);
  if (r.tableName === 'settings' && before && after) {
    const out = [];
    if (Number(before.member_discount_pct) !== Number(after.member_discount_pct)) out.push(`Changed the standard member discount: ${pct(before.member_discount_pct)} → ${pct(after.member_discount_pct)}`);
    if (before.member_discount_on_rx !== after.member_discount_on_rx) out.push(`Prescription medicines ${after.member_discount_on_rx ? 'now get' : 'no longer get'} the member discount`);
    if (before.lucky_draw_enabled !== undefined && before.lucky_draw_enabled !== after.lucky_draw_enabled) out.push(after.lucky_draw_enabled ? 'Turned the Lucky Draw on' : 'Paused the Lucky Draw');
    const prizes = prizeChanges(before.lucky_draw_prizes, after.lucky_draw_prizes);
    if (prizes.length) out.push(`Changed the Lucky Draw prizes: ${prizes.join(', ')}`);
    return out.join('; ') || 'Updated the settings';
  }
  const NOUN: Record<string, string> = { products: 'product', categories: 'category', subcategories: 'subcategory', coupons: 'coupon' };
  if (r.tableName && NOUN[r.tableName]) {
    const row = after ?? before;
    const label = `${NOUN[r.tableName]} "${String(row?.name ?? '')}"`;
    if (r.action === 'INSERT') return `Added ${label}`;
    if (r.action === 'DELETE') return `Deleted ${label}`;
    const c = changes(before, after);
    return c.length ? `Changed ${label}: ${c.join(', ')}` : `Updated ${label}`;
  }
  if (r.action === 'site.publish') return 'Published the changes to the website';
  if (r.action === 'member.deactivate') return `Deactivated member ${String(after?.name ?? 'account')}`;
  if (r.action === 'member.reactivate') return `Reactivated member ${String(after?.name ?? 'account')}`;
  if (r.action === 'member.signout') return `Signed out member ${String(after?.name ?? 'account')} everywhere`;
  if (r.action === 'member.reset_link') return `Created a password reset link for member ${String(after?.name ?? 'account')}`;
  if (r.action === 'member.order.approved') return `Approved order #${String(after?.orderRef ?? '')} for ${String(after?.name ?? 'member')}`;
  if (r.action === 'member.order.completed') return `Completed order #${String(after?.orderRef ?? '')} for ${String(after?.name ?? 'member')}`;
  if (r.action === 'member.order.cancelled') return `Cancelled order #${String(after?.orderRef ?? '')} for ${String(after?.name ?? 'member')}`;
  if (r.action === 'member.rx.status') return `Marked prescription ${String(after?.rxRef ?? '')} for ${String(after?.name ?? 'member')} as ${String(after?.status ?? 'reviewed')}`;
  if (r.tableName === 'product_images') return r.action === 'INSERT' ? 'Added a product photo' : r.action === 'DELETE' ? 'Removed a product photo' : 'Reordered product photos';
  if (!r.tableName) return r.action.replace(/[._]/g, ' ');
  return `${r.action.toLowerCase()} on ${r.tableName.replace(/_/g, ' ')}`;
}

type Prizes = Record<string, { chance?: number; amount?: number }> | undefined;
/** "Rs. 10 off → Rs. 15 off", "Try Again 40% → 35%" for each prize that changed. */
function prizeChanges(before: unknown, after: unknown) {
  const b = before as Prizes;
  const a = after as Prizes;
  if (!b || !a) return [];
  return PRIZES.flatMap((x) => {
    const was = b[x.key] ?? {};
    const now = a[x.key] ?? {};
    const out = [];
    if (was.amount !== now.amount) out.push(`${prizeLabel(x.key, was.amount)} → ${prizeLabel(x.key, now.amount)}`);
    if (was.chance !== now.chance) out.push(`${prizeLabel(x.key, now.amount)} ${pct(was.chance)} → ${pct(now.chance)}`);
    return out;
  });
}

const STEP: Record<string, string> = { review: 'Sent {p} for review', published: 'Published {p}', draft: 'Moved {p} back to draft', trash: 'Moved {p} to the trash' };
const POST_FIELD: Record<string, string> = { title: 'title', body: 'text', excerpt: 'search description', labels: 'labels', cover_path: 'cover photo', cover_alt: 'cover photo', slug: 'web address', publish_at: 'publish time', product_id: 'related product' };

/** Blog posts in steps ("Published blog post …"); an edit names what changed, never the text itself. */
function describePost(action: string, before: Record<string, unknown> | null, after: Record<string, unknown> | null) {
  const p = `blog post "${String((after ?? before)?.title ?? '')}"`;
  if (action === 'INSERT') return `Started ${p}`;
  if (action === 'DELETE') return `Deleted ${p} for good`;
  if (before?.status !== after?.status && STEP[String(after?.status)]) return STEP[String(after?.status)].replace('{p}', p);
  const fields = [...new Set(Object.keys(POST_FIELD).filter((k) => JSON.stringify(before?.[k]) !== JSON.stringify(after?.[k])).map((k) => POST_FIELD[k]))];
  return fields.length ? `Edited ${p} (${fields.join(', ')})` : `Updated ${p}`;
}

const SCREEN: Record<string, string> = { offer: 'Offer', rx: 'Prescriptions', surgical: 'Surgical products', members: 'Members' };

/** A home banner screen: which photo was added, replaced or removed, never the raw file paths. */
function describeBanner(before: Record<string, unknown> | null, after: Record<string, unknown> | null) {
  const screen = `home banner screen "${SCREEN[String((after ?? before)?.slot)] ?? '?'}"`;
  if (!before || !after) return `Updated the ${screen}`;
  const out: string[] = [];
  for (const [col, name] of [['wide_path', 'computer photo'], ['phone_path', 'phone photo']] as const) {
    if (before[col] === after[col]) continue;
    out.push(!after[col] ? `removed the ${name}` : before[col] ? `replaced the ${name}` : `added a ${name}`);
  }
  if (before.alt !== after.alt) out.push('changed the photo description');
  if (before.link !== after.link) out.push(`now links to ${String(after.link) || 'nothing'}`);
  return out.length ? `${screen[0].toUpperCase()}${screen.slice(1)}: ${out.join(', ')}` : `Updated the ${screen}`;
}
