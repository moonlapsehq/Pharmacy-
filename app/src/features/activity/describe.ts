// Turns raw audit rows into plain sentences. Never shows secrets (token hashes etc.).
const HIDDEN = new Set(['updated_at', 'created_at', 'token_hash', 'id', 'slug', 'category_id', 'subcategory_id']);
const FIELD: Record<string, string> = { banned: 'deactivated', email_verified: 'email verified' };

type Row = { action: string; tableName: string | null; before: unknown; after: unknown; subjectName: string | null };

function changes(before: Record<string, unknown> | null, after: Record<string, unknown> | null) {
  if (!before || !after) return [];
  return Object.keys(after)
    .filter((k) => !HIDDEN.has(k) && JSON.stringify(before[k]) !== JSON.stringify(after[k]))
    .map((k) => `${FIELD[k] ?? k.replace(/_/g, ' ')}: ${String(before[k] ?? '—')} → ${String(after[k] ?? '—')}`);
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
  const NOUN: Record<string, string> = { products: 'product', categories: 'category', subcategories: 'subcategory' };
  if (r.tableName && NOUN[r.tableName]) {
    const row = after ?? before;
    const label = `${NOUN[r.tableName]} "${String(row?.name ?? '')}"`;
    if (r.action === 'INSERT') return `Added ${label}`;
    if (r.action === 'DELETE') return `Deleted ${label}`;
    const c = changes(before, after);
    return c.length ? `Changed ${label}: ${c.join(', ')}` : `Updated ${label}`;
  }
  if (r.action === 'site.publish') return 'Published the changes to the website';
  if (r.tableName === 'product_images') return r.action === 'INSERT' ? 'Added a product photo' : r.action === 'DELETE' ? 'Removed a product photo' : 'Reordered product photos';
  if (!r.tableName) return r.action.replace(/[._]/g, ' ');
  return `${r.action.toLowerCase()} on ${r.tableName.replace(/_/g, ' ')}`;
}
