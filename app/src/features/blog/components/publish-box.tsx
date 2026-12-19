'use client';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import type { StaffRole } from '@/features/auth/roles';
import { formatDateTime } from '@/lib/format';
import { fieldCls } from '@/lib/ui';
import { allowed, liveState, type PostOp, type PostStatus } from '../workflow';
import { PostStatus as StatusBadge } from './post-status';

type Op = Exclude<PostOp, 'edit'>;
type Me = { id: string; role: StaffRole; name: string };
type PostInfo = { status: PostStatus; authorId: string | null; publishAt: string | null; approver: string | null; reviewerName: string | null };

/** Today + 1 hour, as a datetime-local value in Nepal time (the schedule field's starting value). */
function nextHourNepal() {
  const t = new Date(Date.now() + 3600_000 + (5 * 60 + 45) * 60_000);
  return t.toISOString().slice(0, 13) + ':00';
}

/** Status, the save button, and every step the person may take next (only what workflow.ts allows). */
export function PublishBox({
  post,
  me,
  busy,
  canEdit,
  autosaves,
  dirty,
  saveLine,
  onSave,
  onOp,
}: {
  post: PostInfo;
  me: Me;
  busy: boolean;
  canEdit: boolean;
  autosaves: boolean;
  dirty: boolean;
  saveLine: React.ReactNode;
  onSave: () => void;
  onOp: (op: Op, opts?: { publishAt?: string }) => void;
}) {
  const [ask, setAsk] = useState<Op | null>(null);
  const [when, setWhen] = useState(nextHourNepal);
  const may = (op: Op) => allowed(op, me, post);
  const state = liveState({ status: post.status, publishAt: post.publishAt ? new Date(post.publishAt) : null });
  const reviewer =
    me.role === 'pharmacist' ? `The post will show “Reviewed by ${me.name}, pharmacist”.` : 'Published from the owner’s account, the post shows no “Reviewed by” line.';

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between gap-2 text-base">
          Publish <StatusBadge state={state} />
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4 text-sm">
        {post.publishAt && (state === 'live' || state === 'scheduled') && (
          <p className="text-ink-2">
            {state === 'scheduled' ? 'Goes live ' : 'Published '}
            <span className="num font-medium text-foreground">{formatDateTime(post.publishAt)}</span>
            {post.reviewerName ? `. Reviewed by ${post.reviewerName}.` : post.approver ? `. Approved by ${post.approver}.` : '.'}
          </p>
        )}
        {state === 'review' && <p className="text-ink-2">Waiting for a pharmacist or the owner to publish it.</p>}
        {state === 'trash' && <p className="text-ink-2">In the trash: not on the website.</p>}
        {!canEdit && state !== 'trash' && <p className="text-ink-2">Only a pharmacist or the owner can change a published post.</p>}

        {canEdit && (
          <div className="grid gap-1.5">
            <Button type="button" variant={autosaves ? 'outline' : 'default'} disabled={busy || !dirty} onClick={onSave}>
              {autosaves ? 'Save draft' : 'Update'}
            </Button>
            <div className="min-h-5 text-xs text-muted-foreground" aria-live="polite">
              {saveLine}
            </div>
          </div>
        )}

        {may('submit') && !may('publish') && (
          <Button type="button" disabled={busy} onClick={() => onOp('submit')}>
            Send for review
          </Button>
        )}

        {may('publish') && (
          <div className="grid min-w-0 gap-2 rounded-lg border border-border p-3">
            {state !== 'live' && (
              <Button type="button" disabled={busy} onClick={() => onOp('publish')}>
                Publish now
              </Button>
            )}
            <Label htmlFor="publishAt" className="mt-1">
              {state === 'scheduled' ? 'Change the time' : state === 'live' ? 'Publish date' : 'Or schedule for'} <span className="font-normal text-muted-foreground">(Nepal time)</span>
            </Label>
            <div className="flex flex-wrap gap-2">
              <input id="publishAt" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} className={`${fieldCls} h-9 min-w-0 flex-1 basis-44`} />
              <Button type="button" variant="outline" disabled={busy || !when} onClick={() => onOp('publish', { publishAt: when })}>
                Schedule
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">{reviewer} It reaches the website at the next Publish changes.</p>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {may('unpublish') && (
            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => setAsk('unpublish')}>
              Revert to draft
            </Button>
          )}
          {may('restore') && (
            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => onOp('restore')}>
              Restore
            </Button>
          )}
          {may('trash') && (
            <Button type="button" variant="outline" size="sm" className="text-red-600" disabled={busy} onClick={() => setAsk('trash')}>
              Move to trash
            </Button>
          )}
          {may('delete') && (
            <Button type="button" variant="outline" size="sm" className="text-red-600" disabled={busy} onClick={() => setAsk('delete')}>
              Delete for good
            </Button>
          )}
        </div>
      </CardContent>

      <ConfirmDialog
        open={ask === 'unpublish'}
        onOpenChange={(o) => !o && setAsk(null)}
        title="Revert to draft?"
        description="The post leaves the website at the next Publish changes. Its web address stays the same if you publish it again."
        confirmLabel="Revert to draft"
        pending={busy}
        onConfirm={() => (setAsk(null), onOp('unpublish'))}
      />
      <ConfirmDialog
        open={ask === 'trash'}
        onOpenChange={(o) => !o && setAsk(null)}
        title="Move this post to the trash?"
        description="It leaves the website at the next Publish changes. A pharmacist or the owner can restore it."
        confirmLabel="Move to trash"
        pending={busy}
        onConfirm={() => (setAsk(null), onOp('trash'))}
      />
      <ConfirmDialog
        open={ask === 'delete'}
        onOpenChange={(o) => !o && setAsk(null)}
        title="Delete this post for good?"
        description="The post and its photos are deleted. This can't be undone; the activity log keeps a record."
        confirmLabel="Delete for good"
        destructive
        pending={busy}
        onConfirm={() => (setAsk(null), onOp('delete'))}
      />
    </Card>
  );
}
