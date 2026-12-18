import Link from 'next/link';
import { Button } from '@/components/ui/button';

export default function DashNotFound() {
  return (
    <div className="mx-auto grid max-w-md gap-3 rounded-xl border border-border bg-card p-8 text-center">
      <h1 className="text-lg font-semibold">Page not found</h1>
      <p className="text-sm text-muted-foreground">It may have been deleted, or your role doesn&apos;t include it.</p>
      <Button className="justify-self-center" nativeButton={false} render={<Link href="/" />}>
        Back to overview
      </Button>
    </div>
  );
}
