// Turns raw audit rows into plain sentences. Never shows secrets (token hashes etc.).
const HIDDEN = new Set(['updated_at', 'created_at', 'token_hash', 'id']);
const FIELD: Record<string, string> = { banned: 'deactivated', two_factor_enabled: 'authenticator', email_verified: 'email verified' };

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
    if (c.length === 1 && c[0] === 'authenticator: false → true') return `${who} turned on their authenticator app`;
    return c.length ? `Changed ${who}: ${c.join(', ')}` : `Updated ${who}`;
  }
  if (r.tableName === 'staff_invites') {
    if (r.action === 'INSERT') return `Created an access link for ${who}`;
    if (after?.used_at && !before?.used_at) return `Access link for ${who} used or cancelled`;
    return `Updated an access link for ${who}`;
  }
  if (!r.tableName) return r.action.replace(/[._]/g, ' ');
  return `${r.action.toLowerCase()} on ${r.tableName.replace(/_/g, ' ')}`;
}
