'use client';
import { Globe } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAction } from '@/hooks/use-action';
import { formatShortDateTime, plural } from '@/lib/format';
import { publishSite } from '../actions';
import type { PublishStatus } from '../queries';

/** Product changes reach the website only when someone publishes them. */
export function PublishCard({ connected, lastAt, pending: changes }: PublishStatus) {
  const { pending, run } = useAction();
  return (
    <section className="flex flex-wrap items-center gap-4 rounded-xl border border-border bg-card px-5 py-4">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand-surface text-brand-text">
        <Globe size={19} />
      </span>
      <div className="min-w-44 flex-1">
        <p className="font-semibold">{changes > 0 ? `${plural(changes, 'change')} not on the website yet` : 'The website is up to date'}</p>
        <p className="text-sm text-muted-foreground">
          {lastAt ? `Last published ${formatShortDateTime(lastAt)}. ` : 'Not published from the dashboard yet. '}
          {connected ? 'Publishing takes about a minute.' : 'Publishing is not connected yet.'}
        </p>
      </div>
      <Button pending={pending} disabled={!connected} onClick={() => run(publishSite, { success: 'Publishing started. The website updates in about a minute.' })}>
        {pending ? 'Publishing…' : 'Publish changes'}
      </Button>
    </section>
  );
}
