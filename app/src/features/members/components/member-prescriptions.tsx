'use client';
import { CheckCircle2, FileText, HelpCircle, MessageCircle, XCircle } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAction } from '@/hooks/use-action';
import { formatDateTime, plural } from '@/lib/format';
import { updatePrescriptionStatus } from '../actions';
import { RX_STATUS_LABEL, type RxStatus } from '../prescriptions';
import type { MemberProfileData } from '../queries';

const BADGE: Record<RxStatus, 'due' | 'in' | 'outline' | 'secondary'> = {
  pending: 'due',
  verified: 'in',
  clarify: 'outline',
  rejected: 'secondary',
};

const kb = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / (1024 * 1024)).toFixed(1)} MB`);

/** The member's prescriptions: their photos and PDFs, details, and the pharmacist's review. */
export function MemberPrescriptions({
  data,
  canReview,
  waHref,
}: {
  data: MemberProfileData;
  canReview: boolean;
  waHref: (text: string) => string | null;
}) {
  const { member, prescriptions } = data;
  const [notes, setNotes] = useState<Record<string, string>>({});
  const { pending, run } = useAction();

  if (!prescriptions.length) {
    return (
      <div className="rounded-xl border border-border bg-card px-6 py-10 text-center">
        <p className="font-medium text-foreground">No prescriptions sent by this member yet.</p>
        <p className="mt-1 text-sm text-muted-foreground">When {member.name} uploads a prescription on the website while signed in, it appears here.</p>
      </div>
    );
  }

  return (
    <div className="grid gap-4">
      {prescriptions.map((p) => {
        const note = notes[p.id] ?? p.staffNote ?? '';
        const reply = waHref(`Namaste ${p.patientName}, about your prescription ${p.rxRef} at Jaimini Pharmacy: `);
        const setStatus = (status: RxStatus) =>
          run(() => updatePrescriptionStatus({ prescriptionId: p.id, status, staffNote: note }), {
            success: `Prescription ${p.rxRef} marked ${RX_STATUS_LABEL[status]}.`,
          });
        return (
          <article key={p.id} className="overflow-hidden rounded-xl border border-border bg-card">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border bg-background/40 px-4 py-3.5 sm:px-5">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-bold text-foreground">{p.rxRef}</span>
                  <Badge variant={BADGE[p.status]}>{RX_STATUS_LABEL[p.status]}</Badge>
                </div>
                <p className="num mt-1 text-xs text-muted-foreground">
                  Sent {formatDateTime(p.createdAt)} · {plural(p.files.length, 'file')}
                </p>
                {p.reviewedAt && (
                  <p className="num mt-1 text-xs text-muted-foreground">
                    Reviewed {formatDateTime(p.reviewedAt)}
                    {p.reviewedByName ? ` by ${p.reviewedByName}` : ''}
                  </p>
                )}
              </div>
              {reply && (
                <Button variant="outline" size="sm" nativeButton={false} render={<a href={reply} target="_blank" rel="noopener noreferrer" />}>
                  <MessageCircle /> Reply on WhatsApp
                </Button>
              )}
            </div>

            <dl className="grid gap-3 px-4 pt-4 text-sm sm:grid-cols-3 sm:px-5">
              <div>
                <dt className="text-xs text-muted-foreground">Patient name</dt>
                <dd className="font-medium">{p.patientName}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Mobile</dt>
                <dd className="num font-medium">{p.phone}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Related order</dt>
                <dd className="font-mono font-medium">{p.orderRef || '—'}</dd>
              </div>
              {p.notes && (
                <div className="sm:col-span-3">
                  <dt className="text-xs text-muted-foreground">Customer note</dt>
                  <dd className="whitespace-pre-line text-ink-2">{p.notes}</dd>
                </div>
              )}
            </dl>

            <ul className="grid grid-cols-2 gap-3 px-4 py-4 sm:grid-cols-3 sm:px-5 lg:grid-cols-4">
              {p.files.map((f) => (
                <li key={f.id} className="overflow-hidden rounded-lg border border-border bg-background">
                  {!f.url ? (
                    <p className="flex aspect-[3/4] items-center justify-center p-3 text-center text-xs text-muted-foreground">Can&apos;t open this file right now. Reload the page.</p>
                  ) : f.kind === 'image' ? (
                    <a href={f.url} target="_blank" rel="noopener noreferrer" className="block" aria-label={`Open ${f.name} full size`}>
                      {/* A short-lived private link, so Next's image optimizer is not used. */}
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={f.url} alt={`Prescription photo: ${f.name}`} loading="lazy" className="aspect-[3/4] w-full bg-white object-contain" />
                    </a>
                  ) : (
                    <a
                      href={f.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex aspect-[3/4] flex-col items-center justify-center gap-2 p-3 text-center text-sm font-medium text-foreground hover:bg-muted"
                    >
                      <FileText className="size-8 text-muted-foreground" /> Open PDF
                    </a>
                  )}
                  <p className="truncate border-t border-border px-2 py-1.5 text-xs text-muted-foreground" title={f.name}>
                    {f.name} · {kb(f.bytes)}
                  </p>
                </li>
              ))}
            </ul>

            <div className="grid gap-2 border-t border-border px-4 py-4 sm:px-5">
              {canReview ? (
                <>
                  <label className="grid max-w-md gap-1 text-xs font-medium text-muted-foreground">
                    Note for the member (optional, shown in their account)
                    <Input
                      value={note}
                      maxLength={300}
                      placeholder="e.g. Please send a clearer photo of page 2"
                      onChange={(e) => setNotes((prev) => ({ ...prev, [p.id]: e.target.value }))}
                    />
                  </label>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button size="sm" pending={pending} disabled={p.status === 'verified'} onClick={() => setStatus('verified')}>
                      <CheckCircle2 /> Verified
                    </Button>
                    <Button size="sm" variant="outline" pending={pending} disabled={p.status === 'clarify'} onClick={() => setStatus('clarify')}>
                      <HelpCircle /> Needs clarification
                    </Button>
                    <Button size="sm" variant="outline" className="text-red-600 hover:text-red-700" pending={pending} disabled={p.status === 'rejected'} onClick={() => setStatus('rejected')}>
                      <XCircle /> Reject
                    </Button>
                  </div>
                </>
              ) : p.staffNote ? (
                <p className="text-sm text-ink-2">
                  <span className="font-medium text-muted-foreground">Staff note:</span> {p.staffNote}
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">Only a pharmacist or the owner can mark prescriptions as checked.</p>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}
