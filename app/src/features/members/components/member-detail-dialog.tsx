'use client';
import { Copy, MessageCircle } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { formatDateTime } from '@/lib/format';
import type { MemberView } from './member-table';

function whatsAppHref(phoneNormalized: string): string | null {
  if (/^9\d{9}$/.test(phoneNormalized)) return `https://wa.me/977${phoneNormalized}`;
  if (/^\d{10,15}$/.test(phoneNormalized)) return `https://wa.me/${phoneNormalized}`;
  return null;
}

export function MemberDetailDialog({ member, onClose }: { member: MemberView | null; onClose: () => void }) {
  const wa = member ? whatsAppHref(member.phoneNormalized) : null;
  const copy = async (value: string, label: string) => {
    await navigator.clipboard.writeText(value);
    toast.success(`${label} copied.`);
  };

  return (
    <Dialog open={!!member} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2">
            <span>{member?.name}</span>
            {member && (member.active ? <Badge variant="in">Active</Badge> : <Badge variant="secondary">Deactivated</Badge>)}
          </DialogTitle>
          <DialogDescription>Registered storefront member details and 30-day session status.</DialogDescription>
        </DialogHeader>
        {member && (
          <dl className="grid gap-3 text-sm">
            <div className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2">
              <div className="min-w-0">
                <dt className="text-xs text-muted-foreground">Email</dt>
                <dd className="truncate font-medium">{member.email}</dd>
              </div>
              <Button variant="ghost" size="sm" onClick={() => copy(member.email, 'Email')} aria-label="Copy email">
                <Copy />
              </Button>
            </div>
            <div className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2">
              <div className="min-w-0">
                <dt className="text-xs text-muted-foreground">Mobile number</dt>
                <dd className="num font-medium">{member.phone}</dd>
              </div>
              <div className="flex shrink-0 gap-1">
                <Button variant="ghost" size="sm" onClick={() => copy(member.phone, 'Mobile number')} aria-label="Copy mobile number">
                  <Copy />
                </Button>
                {wa && (
                  <Button variant="outline" size="sm" nativeButton={false} render={<a href={wa} target="_blank" rel="noopener noreferrer" />}>
                    <MessageCircle /> WhatsApp
                  </Button>
                )}
              </div>
            </div>
            <div className="rounded-lg border border-border px-3 py-2">
              <dt className="text-xs text-muted-foreground">Default delivery address</dt>
              <dd className="font-medium">{member.address || 'Not saved yet'}</dd>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg border border-border px-3 py-2">
                <dt className="text-xs text-muted-foreground">Joined</dt>
                <dd className="num font-medium">{formatDateTime(member.createdAt)}</dd>
              </div>
              <div className="rounded-lg border border-border px-3 py-2">
                <dt className="text-xs text-muted-foreground">Last login</dt>
                <dd className="num font-medium">{member.lastLoginAt ? formatDateTime(member.lastLoginAt) : 'Never'}</dd>
              </div>
              <div className="rounded-lg border border-border px-3 py-2">
                <dt className="text-xs text-muted-foreground">Last activity</dt>
                <dd className="num font-medium">{member.lastSeenAt ? formatDateTime(member.lastSeenAt) : '—'}</dd>
              </div>
              <div className="rounded-lg border border-border px-3 py-2">
                <dt className="text-xs text-muted-foreground">30-day session</dt>
                <dd className="num font-medium">
                  {member.sessionExpiresAt ? `Active (${member.activeSessions}) · expires ${formatDateTime(member.sessionExpiresAt)}` : 'Expired / signed out'}
                </dd>
              </div>
            </div>
          </dl>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
