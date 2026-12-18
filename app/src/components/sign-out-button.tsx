'use client';
import { Button } from '@/components/ui/button';
import { signOut } from '@/features/auth/auth-client';

export function SignOutButton({ className }: { className?: string }) {
  return (
    <Button
      variant="outline"
      className={className}
      onClick={signOut}
    >
      Sign out
    </Button>
  );
}
