'use client';
import { ArrowLeft, CheckCircle2, Copy, KeyRound, LogOut, MessageCircle, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAction } from '@/hooks/use-action';
import { formatDateTime, formatRs, plural } from '@/lib/format';
import { cn } from '@/lib/utils';
import { createMemberResetLink, setMemberActive, signOutMember, updateMemberOrderStatus } from '../actions';
import type { MemberOrderStatus } from '../orders';
import type { MemberProfileData } from '../queries';
import { SpinList } from '@/features/lucky-draw/components/spin-list';
import { MemberPrescriptions } from './member-prescriptions';
import { MemberResetLinkDialog } from './member-reset-link-dialog';

const STATUS_BADGE: Record<MemberOrderStatus, { variant: 'due' | 'in' | 'default' | 'secondary'; label: string }> = {
  pending: { variant: 'due', label: 'Pending Confirmation' },
  approved: { variant: 'in', label: 'Approved' },
  completed: { variant: 'default', label: 'Completed' },
  cancelled: { variant: 'secondary', label: 'Cancelled' },
};

function waHref(phoneNormalized: string, text?: string) {
  const num = /^9\d{9}$/.test(phoneNormalized) ? `977${phoneNormalized}` : /^\d{10,15}$/.test(phoneNormalized) ? phoneNormalized : null;
  if (!num) return null;
  return text ? `https://wa.me/${num}?text=${encodeURIComponent(text)}` : `https://wa.me/${num}`;
}

export function MemberProfileView({
  data,
  canManage,
  canOrders,
  canReviewRx,
}: {
  data: MemberProfileData;
  canManage: boolean;
  canOrders: boolean;
  canReviewRx: boolean;
}) {
  const { member, orders, prescriptions, spins } = data;
  const [view, setView] = useState<'orders' | 'rx' | 'spins'>('orders');
  const pendingRx = prescriptions.filter((p) => p.status === 'pending').length;
  const [filter, setFilter] = useState<'all' | MemberOrderStatus>('all');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [deactivating, setDeactivating] = useState(false);
  const [resetLink, setResetLink] = useState<{ name: string; phoneNormalized: string; url: string } | null>(null);
  const { pending, run } = useAction();

  const copy = async (value: string, label: string) => {
    await navigator.clipboard.writeText(value);
    toast.success(`${label} copied.`);
  };

  const counts = {
    all: orders.length,
    pending: orders.filter((o) => o.status === 'pending').length,
    approved: orders.filter((o) => o.status === 'approved').length,
    completed: orders.filter((o) => o.status === 'completed').length,
    cancelled: orders.filter((o) => o.status === 'cancelled').length,
  };
  const visible = filter === 'all' ? orders : orders.filter((o) => o.status === filter);
  const directWa = waHref(member.phoneNormalized);

  return (
    <div className="grid gap-6">
      <div>
        <Link href="/members" className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground">
          <ArrowLeft size={16} /> Back to Members
        </Link>
      </div>

      {/* Profile Header Card */}
      <section className="rounded-xl border border-border bg-card p-5 sm:p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="flex items-start gap-4">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-brand-surface text-lg font-bold text-brand-text">
              {member.name.trim().charAt(0).toUpperCase()}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-bold tracking-tight text-foreground">{member.name}</h1>
                {member.active ? <Badge variant="in">Active</Badge> : <Badge variant="secondary">Deactivated</Badge>}
                {member.sessionExpiresAt ? <Badge variant="outline">Signed in (30d)</Badge> : <Badge variant="ghost">Session expired</Badge>}
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                Verified storefront member · {plural(orders.length, 'order')} placed
                {counts.pending > 0 ? ` · ${counts.pending} waiting for approval` : ''}
                {pendingRx > 0 ? ` · ${plural(pendingRx, 'prescription')} to check` : ''}
              </p>
            </div>
          </div>

          {canManage && (
            <div className="flex flex-wrap gap-2">
              {member.active && (
                <Button
                  variant="outline"
                  size="sm"
                  pending={pending}
                  onClick={() =>
                    run(() => createMemberResetLink({ memberId: member.id }), {
                      onSuccess: (r) => r.link && setResetLink({ name: member.name, phoneNormalized: member.phoneNormalized, url: r.link }),
                    })
                  }
                >
                  <KeyRound /> Reset link
                </Button>
              )}
              {member.activeSessions > 0 && (
                <Button
                  variant="outline"
                  size="sm"
                  pending={pending}
                  onClick={() => run(() => signOutMember({ memberId: member.id }), { success: `Signed out ${member.name} everywhere.` })}
                >
                  <LogOut /> Sign out
                </Button>
              )}
              {member.active ? (
                <Button variant="outline" size="sm" className="text-red-600 hover:text-red-700" disabled={pending} onClick={() => setDeactivating(true)}>
                  Deactivate
                </Button>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  pending={pending}
                  onClick={() => run(() => setMemberActive({ memberId: member.id, active: true }), { success: `${member.name} can sign in again.` })}
                >
                  Reactivate
                </Button>
              )}
            </div>
          )}
        </div>

        <dl className="mt-5 grid gap-3 border-t border-border pt-5 text-sm sm:grid-cols-2 xl:grid-cols-4">
          <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background/50 px-3 py-2.5">
            <div className="min-w-0">
              <dt className="text-xs text-muted-foreground">Email</dt>
              <dd className="truncate font-medium" title={member.email}>{member.email}</dd>
            </div>
            <Button variant="ghost" size="sm" onClick={() => copy(member.email, 'Email')} aria-label="Copy email">
              <Copy />
            </Button>
          </div>
          <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background/50 px-3 py-2.5">
            <div className="min-w-0">
              <dt className="text-xs text-muted-foreground">Mobile</dt>
              <dd className="num font-medium">{member.phone}</dd>
            </div>
            <div className="flex shrink-0 gap-0.5">
              <Button variant="ghost" size="sm" onClick={() => copy(member.phone, 'Mobile')} aria-label="Copy mobile number">
                <Copy />
              </Button>
              {directWa && (
                <Button variant="ghost" size="sm" nativeButton={false} render={<a href={directWa} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp member" />}>
                  <MessageCircle />
                </Button>
              )}
            </div>
          </div>
          <div className="rounded-lg border border-border bg-background/50 px-3 py-2.5">
            <dt className="text-xs text-muted-foreground">Default address</dt>
            <dd className="truncate font-medium" title={member.address || undefined}>{member.address || 'Not saved yet'}</dd>
          </div>
          <div className="rounded-lg border border-border bg-background/50 px-3 py-2.5">
            <dt className="text-xs text-muted-foreground">30-day session &amp; joined</dt>
            <dd className="num text-xs font-medium text-ink-2">
              {member.sessionExpiresAt ? `Expires ${formatDateTime(member.sessionExpiresAt)}` : 'Expired / signed out'}
            </dd>
            <dd className="num text-xs text-muted-foreground">Joined {formatDateTime(member.createdAt)}</dd>
          </div>
        </dl>
      </section>

      {/* Orders and prescriptions, one at a time */}
      <div className="flex gap-1 border-b border-border" role="tablist" aria-label="Member records">
        {(
          [
            ['orders', 'Orders', orders.length],
            ['rx', 'Prescriptions', prescriptions.length],
            ['spins', 'Lucky Draw', spins.length],
          ] as const
        ).map(([key, label, n]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={view === key}
            onClick={() => setView(key)}
            className={cn(
              '-mb-px border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors',
              view === key ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'
            )}
          >
            {label} <span className="num font-normal opacity-80">({n})</span>
            {key === 'rx' && pendingRx > 0 && <span className="ml-1.5 inline-block size-2 rounded-full bg-amber-500 align-middle" aria-label={`${pendingRx} to check`} />}
          </button>
        ))}
      </div>

      {view === 'rx' && (
        <section className="grid gap-4">
          <div>
            <h2 className="text-lg font-semibold text-foreground">Prescriptions</h2>
            <p className="text-sm text-muted-foreground">Photos and PDFs this member sent from the website. Only staff can open them, and each link expires after 30 minutes.</p>
          </div>
          <MemberPrescriptions data={data} canReview={canReviewRx} waHref={(text) => waHref(member.phoneNormalized, text)} />
        </section>
      )}

      {view === 'spins' && (
        <section className="grid gap-4">
          <div>
            <h2 className="text-lg font-semibold text-foreground">Lucky Draw</h2>
            <p className="text-sm text-muted-foreground">Every spin and what became of its prize. A reward is taken off automatically at the member&apos;s next order and can be used once.</p>
          </div>
          <SpinList spins={spins} />
        </section>
      )}

      {/* Member Order History & Approval */}
      {view === 'orders' && (
      <section className="grid gap-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-foreground">Member order history</h2>
            <p className="text-sm text-muted-foreground">
              Verify WhatsApp orders against this member&apos;s server-recorded prices and discounts, then approve.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter orders by status">
            {(
              [
                ['all', 'All'],
                ['pending', 'Pending'],
                ['approved', 'Approved'],
                ['completed', 'Completed'],
                ['cancelled', 'Cancelled'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={filter === key}
                onClick={() => setFilter(key)}
                className={cn(
                  'rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors',
                  filter === key
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border bg-card text-ink-2 hover:border-border-strong hover:text-foreground'
                )}
              >
                {label} <span className="num opacity-80">({counts[key]})</span>
              </button>
            ))}
          </div>
        </div>

        {!visible.length ? (
          <div className="rounded-xl border border-border bg-card px-6 py-10 text-center">
            <p className="font-medium text-foreground">{orders.length ? 'No orders in this status.' : 'No orders placed by this member yet.'}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              When {member.name} checks out on WhatsApp while signed in, their order appears here for approval.
            </p>
          </div>
        ) : (
          <div className="grid gap-4">
            {visible.map((order) => {
              const badge = STATUS_BADGE[order.status];
              const noteVal = notes[order.id] ?? order.staffNote ?? '';
              const replyWa = waHref(
                member.phoneNormalized,
                `Namaste ${member.name}, your Jaimini Pharmacy order #${order.orderRef} is ${
                  order.status === 'pending' ? 'being reviewed' : order.statusLabel
                }.${order.staffNote ? ` Note: ${order.staffNote}` : ''}`
              );
              return (
                <article key={order.id} className="overflow-hidden rounded-xl border border-border bg-card">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border bg-background/40 px-4 py-3.5 sm:px-5">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-bold text-foreground">#{order.orderRef}</span>
                        <Badge variant={badge.variant}>{badge.label}</Badge>
                        {order.hasRxItems && <Badge variant="due">Rx item</Badge>}
                        {order.hasUnpricedItems && <Badge variant="outline">Has price TBC</Badge>}
                      </div>
                      <p className="num mt-1 text-xs text-muted-foreground">
                        Placed {formatDateTime(order.createdAt)} · {order.fulfillment === 'pickup' ? 'Store pickup' : order.fulfillment === 'delivery' ? 'Home delivery' : 'WhatsApp checkout'}
                        {order.deliveryAddress ? ` · ${order.deliveryAddress}` : ''}
                      </p>
                      {order.notes && <p className="mt-1 text-xs text-ink-2">Customer note: {order.notes}</p>}
                      {order.reviewedAt && (
                        <p className="num mt-1 text-xs text-muted-foreground">
                          Reviewed {formatDateTime(order.reviewedAt)}
                          {order.reviewedByName ? ` by ${order.reviewedByName}` : ''}
                        </p>
                      )}
                    </div>
                    {replyWa && (
                      <Button variant="outline" size="sm" nativeButton={false} render={<a href={replyWa} target="_blank" rel="noopener noreferrer" />}>
                        <MessageCircle /> Reply on WhatsApp
                      </Button>
                    )}
                  </div>

                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Product</TableHead>
                          <TableHead className="w-20 text-right">Qty</TableHead>
                          <TableHead className="w-32 text-right">Unit price</TableHead>
                          <TableHead className="w-24 text-right">Discount</TableHead>
                          <TableHead className="w-32 text-right">Line total</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {order.items.map((item) => (
                          <TableRow key={item.id}>
                            <TableCell fill>
                              <p className="font-medium break-words text-foreground">
                                {item.name}
                                {item.size ? <span className="ml-1.5 rounded bg-brand-surface px-1.5 py-0.5 text-xs font-semibold text-brand-text">Size {item.size}</span> : null}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                <span className="font-mono">{item.sku}</span>
                                {item.pack ? ` · ${item.pack}` : ''}
                                {item.rxRequired ? ' · Rx Required' : ''}
                              </p>
                            </TableCell>
                            <TableCell className="num text-right">{item.qty}</TableCell>
                            <TableCell className="num text-right">{item.priced && item.unitPrice !== null ? formatRs(item.unitPrice) : 'Price TBC'}</TableCell>
                            <TableCell className="num text-right text-muted-foreground">{item.discountPct > 0 ? `${item.discountPct}%` : '—'}</TableCell>
                            <TableCell className="num text-right font-medium">
                              {item.priced && item.lineTotal !== null ? formatRs(item.lineTotal) : 'TBC'}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>

                  <div className="flex flex-col gap-4 border-t border-border px-4 py-4 sm:flex-row sm:items-end sm:justify-between sm:px-5">
                    <div className="grid flex-1 gap-2 sm:max-w-md">
                      {canOrders && (order.status === 'pending' || order.status === 'approved') ? (
                        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
                          Note for member (optional — shown in their account)
                          <Input
                            value={noteVal}
                            maxLength={300}
                            placeholder="e.g. Verified stock & confirmed final price"
                            onChange={(e) => setNotes((prev) => ({ ...prev, [order.id]: e.target.value }))}
                          />
                        </label>
                      ) : order.staffNote ? (
                        <p className="text-sm text-ink-2">
                          <span className="font-medium text-muted-foreground">Staff note:</span> {order.staffNote}
                        </p>
                      ) : null}

                      {canOrders && (order.status === 'pending' || order.status === 'approved') && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          {order.status === 'pending' && (
                            <Button
                              size="sm"
                              pending={pending}
                              onClick={() =>
                                run(
                                  () => updateMemberOrderStatus({ orderId: order.id, status: 'approved', staffNote: noteVal }),
                                  { success: `Order #${order.orderRef} approved.` }
                                )
                              }
                            >
                              <CheckCircle2 /> Approve order
                            </Button>
                          )}
                          {order.status === 'approved' && (
                            <Button
                              size="sm"
                              pending={pending}
                              onClick={() =>
                                run(
                                  () => updateMemberOrderStatus({ orderId: order.id, status: 'completed', staffNote: noteVal }),
                                  { success: `Order #${order.orderRef} marked completed.` }
                                )
                              }
                            >
                              <CheckCircle2 /> Mark completed
                            </Button>
                          )}
                          <Button
                            variant="outline"
                            size="sm"
                            className="text-red-600 hover:text-red-700"
                            pending={pending}
                            onClick={() =>
                              run(
                                () => updateMemberOrderStatus({ orderId: order.id, status: 'cancelled', staffNote: noteVal }),
                                { success: `Order #${order.orderRef} cancelled.` }
                              )
                            }
                          >
                            <XCircle /> Cancel
                          </Button>
                        </div>
                      )}
                    </div>

                    <dl className="grid gap-1 text-sm sm:min-w-60 sm:text-right">
                      <div className="flex justify-between gap-6">
                        <dt className="text-muted-foreground">{order.hasUnpricedItems ? 'Subtotal (priced)' : 'Subtotal'}</dt>
                        <dd className="num font-medium">{order.hasPricedItems ? formatRs(order.subtotal) : 'TBC'}</dd>
                      </div>
                      {order.discountAmount > 0 && (
                        <div className="flex justify-between gap-6 text-in">
                          <dt>Member discount</dt>
                          <dd className="num font-medium">-{formatRs(order.discountAmount)}</dd>
                        </div>
                      )}
                      {order.coupon && (
                        <div className="flex justify-between gap-6 text-in">
                          <dt>
                            Coupon {order.coupon.code} ({order.coupon.label})
                          </dt>
                          <dd className="num font-medium">-{formatRs(order.coupon.discount)}</dd>
                        </div>
                      )}
                      {order.coupon?.note && <p className="text-xs font-medium text-due sm:max-w-72">{order.coupon.note}</p>}
                      {order.reward && (
                        <div className="flex justify-between gap-6 text-in">
                          <dt>Lucky Draw ({order.reward.label})</dt>
                          <dd className="num font-medium">{order.reward.prize === 'free_delivery' ? 'No delivery charge' : `-${formatRs(order.reward.discount)}`}</dd>
                        </div>
                      )}
                      {order.reward && order.reward.prize !== 'free_delivery' && order.reward.discount < order.reward.amount && (
                        <p className="text-xs font-medium text-due">Take {formatRs(order.reward.amount - order.reward.discount)} more off the confirmed price.</p>
                      )}
                      <div className="flex justify-between gap-6 border-t border-border pt-1.5 text-base font-bold text-foreground">
                        <dt>Total</dt>
                        <dd className="num">
                          {order.hasUnpricedItems && !order.hasPricedItems
                            ? 'Price TBC'
                            : order.hasUnpricedItems
                            ? `${formatRs(order.total)} + TBC`
                            : formatRs(order.total)}
                        </dd>
                      </div>
                    </dl>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
      )}

      <MemberResetLinkDialog link={resetLink} onClose={() => setResetLink(null)} />
      <ConfirmDialog
        open={deactivating}
        onOpenChange={(o) => !o && setDeactivating(false)}
        title={`Deactivate ${member.name}?`}
        description="They will be signed out immediately and cannot sign in until you reactivate their account."
        confirmLabel="Deactivate"
        destructive
        pending={pending}
        onConfirm={() =>
          run(() => setMemberActive({ memberId: member.id, active: false }), {
            success: `${member.name} is deactivated and signed out.`,
            onSuccess: () => setDeactivating(false),
          })
        }
      />
    </div>
  );
}
