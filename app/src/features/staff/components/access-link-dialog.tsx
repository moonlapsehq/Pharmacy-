'use client';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';

/** Shows a new one-time access link once, with copy and WhatsApp buttons. */
export function AccessLinkDialog({ link, onClose }: { link: { name: string; url: string } | null; onClose: () => void }) {
  return (
    <Dialog open={!!link} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Access link for {link?.name}</DialogTitle>
          <DialogDescription>
            Send this to {link?.name} privately (WhatsApp is fine). It works once and expires in 48 hours. It is shown only now; if it gets lost, make a new one.
          </DialogDescription>
        </DialogHeader>
        <Input readOnly value={link?.url ?? ''} onFocus={(e) => e.currentTarget.select()} aria-label="Access link" />
        <DialogFooter className="gap-2">
          <Button
            variant="outline"
            onClick={async () => {
              await navigator.clipboard.writeText(link?.url ?? '');
              toast.success('Link copied.');
            }}
          >
            Copy link
          </Button>
          <Button
            nativeButton={false}
            render={
              <a
                href={`https://wa.me/?text=${encodeURIComponent(`Your Jaimini Pharmacy dashboard access link (works once, 48 hours): ${link?.url ?? ''}`)}`}
                target="_blank"
                rel="noopener noreferrer"
              />
            }
          >
            Send on WhatsApp
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
