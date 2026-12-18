import Link from 'next/link';

export function TeamCard({ active, pendingInvites }: { active: number; pendingInvites: number }) {
  return (
    <section className="rounded-xl border border-border bg-card p-5">
      <h2 className="text-sm font-semibold">Team</h2>
      <dl className="mt-3 grid grid-cols-2 gap-4">
        <div>
          <dt className="text-xs text-muted-foreground">Staff with access</dt>
          <dd className="display num mt-1 text-[26px]">{active}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Unused access links</dt>
          <dd className="display num mt-1 text-[26px]">{pendingInvites}</dd>
        </div>
      </dl>
      <Link href="/staff" className="mt-3 inline-block text-sm font-semibold text-brand-text hover:underline">
        Manage staff
      </Link>
    </section>
  );
}
