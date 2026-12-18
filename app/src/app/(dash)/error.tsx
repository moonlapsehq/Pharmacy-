'use client';
import { useEffect } from 'react';
import { Button } from '@/components/ui/button';

/** Something unexpected failed while loading a page. The details stay in the server log (matched by the reference). */
export default function DashError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  const ref = error instanceof Error && 'digest' in error ? String(error.digest) : null;
  return (
    <div className="mx-auto grid max-w-md gap-3 rounded-xl border border-border bg-card p-8 text-center">
      <h1 className="text-lg font-semibold">This page couldn&apos;t load</h1>
      <p className="text-sm text-muted-foreground">It may be a connection problem. Try again; if it keeps happening, tell Moonlapse{ref ? ' and give them this reference' : ''}.</p>
      {ref && <p className="num text-xs text-muted-foreground">Reference: {ref}</p>}
      <Button className="justify-self-center" onClick={() => retry()}>
        Try again
      </Button>
    </div>
  );
}
