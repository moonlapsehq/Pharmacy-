'use client';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';

/** Shows a newly created one-time member password reset link once, with Copy and WhatsApp buttons. */
export function MemberResetLinkDialog({
  link,
  onClose,
}: {
  link: { name: string; phoneNormalized: string; url: string } | null;
  onClose: () => void;
}) {
  const waNumber = link && /^9\d{9}$/.test(link.phoneNormalized) ? `977${link.phoneNormalized}` : '';
  const waText = `Namaste ${link?.name ?? ''}, here is your one-time Jaimini Pharmacy password reset link (valid for 24 hours): ${link?.url ?? ''}`;
  const waHref = `https://wa.me/${waNumber}?text=${encodeURIComponent(waText)}`;

  return (
    <Dialog open={!!link} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Password reset link for {link?.name}</DialogTitle>
          <DialogDescription>
            Send this link privately to the member. It works once and expires in 24 hours. It is shown only now; if lost, generate a new one.
          </DialogDescription>
        </DialogHeader>
        <Input readOnly value={link?.url ?? ''} onFocus={(e) => e.currentTarget.select()} aria-label="Password reset link" />
        <DialogFooter className="gap-2">
          <Button
            variant="outline"
            onClick={async () => {
              await navigator.clipboard.writeText(link?.url ?? '');
              toast.success('Reset link copied.');
            }}
          >
            Copy link
          </Button>
          <Button nativeButton={false} render={<a href={waHref} target="_blank" rel="noopener noreferrer" />}>
            Send on WhatsApp
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
