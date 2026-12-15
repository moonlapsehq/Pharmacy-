'use client';
import { Button } from '@/components/ui/button';
import { authClient } from '@/lib/auth-client';

export function SignOutButton({ className }: { className?: string }) {
  return (
    <Button
      variant="outline"
      className={className}
      onClick={async () => {
        await authClient.signOut();
        window.location.href = '/login';
      }}
    >
      Sign out
    </Button>
  );
}
