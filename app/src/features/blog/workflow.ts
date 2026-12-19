// Who may do what with a blog post, and where each step leads. Shared by server and browser:
// the screen shows only the buttons allowed() permits, and every action checks it again.
import type { StaffRole } from '@/features/auth/roles';

export const POST_STATUSES = ['draft', 'review', 'published', 'trash'] as const;
export type PostStatus = (typeof POST_STATUSES)[number];
export type PostOp = 'edit' | 'submit' | 'publish' | 'unpublish' | 'trash' | 'restore' | 'delete';
/** What a reader would see: "scheduled" is a published post whose time hasn't come yet. */
export type LiveState = 'draft' | 'review' | 'scheduled' | 'live' | 'trash';

type Who = { role: StaffRole; id: string };
type Post = { status: PostStatus; authorId: string | null };

const editors = (r: StaffRole) => r === 'pharmacist' || r === 'owner';

const RULES: Record<PostOp, (who: Who, post: Post) => boolean> = {
  edit: (w, p) => p.status === 'draft' || p.status === 'review' || (p.status === 'published' && editors(w.role)),
  submit: (_, p) => p.status === 'draft',
  // From published too: that is how a pharmacist changes the time of a scheduled post.
  publish: (w, p) => editors(w.role) && p.status !== 'trash',
  unpublish: (w, p) => editors(w.role) && p.status === 'published',
  trash: (w, p) =>
    p.status !== 'trash' && (editors(w.role) || ((p.status === 'draft' || p.status === 'review') && p.authorId === w.id)),
  restore: (w, p) => editors(w.role) && p.status === 'trash',
  delete: (w, p) => w.role === 'owner' && p.status === 'trash',
};

export const allowed = (op: PostOp, who: Who, post: Post) => RULES[op](who, post);

const NEXT: Record<PostOp, PostStatus | null> = {
  edit: null,
  submit: 'review',
  publish: 'published',
  unpublish: 'draft',
  trash: 'trash',
  restore: 'draft',
  delete: null,
};
export const nextStatus = (op: PostOp) => NEXT[op];

export function liveState(post: { status: PostStatus; publishAt: Date | null }, now = new Date()): LiveState {
  if (post.status !== 'published') return post.status;
  return post.publishAt && post.publishAt > now ? 'scheduled' : 'live';
}
