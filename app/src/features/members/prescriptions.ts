// Member prescriptions: limits, statuses and file names. Shared by the API, the actions and the dashboard (no server-only imports).
export const RX_MAX_FILES = 5;
export const RX_MAX_BYTES = 10 * 1024 * 1024; // per file, the same limit the website checks
export const RX_STATUSES = ['pending', 'verified', 'clarify', 'rejected'] as const;
export type RxStatus = (typeof RX_STATUSES)[number];

export const RX_STATUS_LABEL: Record<RxStatus, string> = {
  pending: 'Pending Review',
  verified: 'Verified',
  clarify: 'Requires Clarification',
  rejected: 'Rejected',
};

export const RX_REF_RE = /^RX-[0-9]{8}-[A-Z0-9]{4,8}$/;

/** The file name the member sent, made safe to store and show. */
export function cleanFileName(name: string): string {
  const base = String(name || '')
    .split(/[/\\]/)
    .pop()!
    .replace(/[^\w.\- ]+/g, '_')
    .trim()
    .slice(-160);
  return base || 'prescription';
}
