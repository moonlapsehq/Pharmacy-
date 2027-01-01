'use client';
import { Eye, MessageCircle, MoreHorizontal } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAction } from '@/hooks/use-action';
import { formatDateTime, plural } from '@/lib/format';
import { createMemberResetLink, setMemberActive, signOutMember } from '../actions';
import { MemberResetLinkDialog } from './member-reset-link-dialog';

export type MemberView = {
  id: string;
  name: string;
  email: string;
  phone: string;
  phoneNormalized: string;
  address: string | null;
  active: boolean;
  createdAt: string;
  lastLoginAt: string | null;
  lastSeenAt: string | null;
  sessionExpiresAt: string | null;
  activeSessions: number;
  orderCount: number;
  pendingOrders: number;
};

function waUrl(phoneNormalized: string) {
  if (/^9\d{9}$/.test(phoneNormalized)) return `https://wa.me/977${phoneNormalized}`;
  if (/^\d{10,15}$/.test(phoneNormalized)) return `https://wa.me/${phoneNormalized}`;
  return null;
}

export function MemberTable({ rows, canManage, filtered }: { rows: MemberView[]; canManage: boolean; filtered: boolean }) {
  const [deactivating, setDeactivating] = useState<MemberView | null>(null);
  const [resetLink, setResetLink] = useState<{ name: string; phoneNormalized: string; url: string } | null>(null);
  const { pending, run } = useAction();

  if (!rows.length) {
    return (
      <div className="rounded-xl border border-border bg-card px-6 py-12 text-center">
        <p className="font-medium text-foreground">{filtered ? 'No members match these filters.' : 'No members have signed up yet.'}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          {filtered ? 'Try broadening your search or clearing filters.' : 'When customers register on jaiminipharmacy.com, they appear here.'}
        </p>
      </div>
    );
  }

  return (
    <>
      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Member</TableHead>
              <TableHead>Mobile</TableHead>
              <TableHead>Orders</TableHead>
              <TableHead>Status &amp; Session</TableHead>
              <TableHead className="md:max-xl:hidden">Joined</TableHead>
              <TableHead className="w-28 text-right">
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((m) => {
              const wa = waUrl(m.phoneNormalized);
              return (
                <TableRow key={m.id}>
                  <TableCell fill>
                    <Link href={`/members/${m.id}`} title={m.name} className="block truncate font-semibold text-foreground hover:text-brand-text hover:underline">
                      {m.name}
                    </Link>
                    <p className="truncate text-xs text-muted-foreground" title={m.email}>{m.email}</p>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      <span className="num text-sm text-ink-2">{m.phone}</span>
                      {wa && (
                        <a
                          href={wa}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Message ${m.name} on WhatsApp`}
                          className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
                        >
                          <MessageCircle size={15} />
                        </a>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="num text-sm font-medium text-ink-2">{plural(m.orderCount, 'order')}</span>
                      {m.pendingOrders > 0 && <Badge variant="due">{m.pendingOrders} pending</Badge>}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {m.active ? <Badge variant="in">Active</Badge> : <Badge variant="secondary">Deactivated</Badge>}
                      {m.sessionExpiresAt ? <Badge variant="outline">Signed in</Badge> : <Badge variant="ghost">Session expired</Badge>}
                    </div>
                    <p className="num mt-1 text-xs text-muted-foreground">
                      {m.sessionExpiresAt ? `Expires ${formatDateTime(m.sessionExpiresAt)}` : m.lastSeenAt ? `Last active ${formatDateTime(m.lastSeenAt)}` : 'Not active recently'}
                    </p>
                  </TableCell>
                  <TableCell className="num whitespace-nowrap text-sm text-ink-2 md:max-xl:hidden">{formatDateTime(m.createdAt)}</TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <Button variant="outline" size="sm" nativeButton={false} render={<Link href={`/members/${m.id}`} aria-label={`Open profile for ${m.name}`} />}>
                        <Eye /> <span className="max-xl:sr-only">Profile</span>
                      </Button>
                      {canManage && (
                        <DropdownMenu>
                          <DropdownMenuTrigger render={<Button variant="ghost" size="sm" disabled={pending} aria-label={`Actions for ${m.name}`} />}>
                            <MoreHorizontal />
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            {m.active && (
                              <DropdownMenuItem
                                onClick={() =>
                                  run(() => createMemberResetLink({ memberId: m.id }), {
                                    onSuccess: (r) => r.link && setResetLink({ name: m.name, phoneNormalized: m.phoneNormalized, url: r.link }),
                                  })
                                }
                              >
                                Create password reset link
                              </DropdownMenuItem>
                            )}
                            {m.activeSessions > 0 && (
                              <DropdownMenuItem
                                onClick={() =>
                                  run(() => signOutMember({ memberId: m.id }), {
                                    success: `Signed out ${m.name} everywhere.`,
                                  })
                                }
                              >
                                Sign out everywhere
                              </DropdownMenuItem>
                            )}
                            {(m.active || m.activeSessions > 0) && <DropdownMenuSeparator />}
                            {m.active ? (
                              <DropdownMenuItem className="text-red-600 focus:text-red-600" onClick={() => setDeactivating(m)}>
                                Deactivate
                              </DropdownMenuItem>
                            ) : (
                              <DropdownMenuItem
                                onClick={() =>
                                  run(() => setMemberActive({ memberId: m.id, active: true }), {
                                    success: `${m.name} can sign in again.`,
                                  })
                                }
                              >
                                Reactivate
                              </DropdownMenuItem>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      <MemberResetLinkDialog link={resetLink} onClose={() => setResetLink(null)} />
      <ConfirmDialog
        open={!!deactivating}
        onOpenChange={(o) => !o && setDeactivating(null)}
        title={`Deactivate ${deactivating?.name}?`}
        description="They will be signed out immediately and cannot sign in until you reactivate their account."
        confirmLabel="Deactivate"
        destructive
        pending={pending}
        onConfirm={() =>
          deactivating &&
          run(() => setMemberActive({ memberId: deactivating.id, active: false }), {
            success: `${deactivating.name} is deactivated and signed out.`,
            onSuccess: () => setDeactivating(null),
          })
        }
      />
    </>
  );
}
