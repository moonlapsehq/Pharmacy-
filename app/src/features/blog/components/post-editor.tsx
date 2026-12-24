'use client';
import { EditorContent, useEditor } from '@tiptap/react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import type { StaffRole } from '@/features/auth/roles';
import type { ActionResult } from '@/lib/action';
import { formatShortDateTime } from '@/lib/format';
import { postAction, savePost } from '../actions';
import { UNTITLED, postSlug, wordCount, type PostDoc } from '../schema';
import { allowed, type PostOp, type PostStatus } from '../workflow';
import { postExtensions } from './editor-extensions';
import { EditorToolbar } from './editor-toolbar';
import { PostSettings, type PickerCatalog, type Settings } from './post-settings';
import { PublishBox } from './publish-box';

export type EditorPost = {
  id: string;
  title: string;
  excerpt: string | null;
  labels: string[];
  coverPath: string | null;
  coverAlt: string | null;
  productId: string | null;
  slug: string;
  body: PostDoc;
  status: PostStatus;
  publishAt: string | null;
  firstPublishedAt: string | null;
  updatedAt: string;
  authorId: string | null;
  approver: string | null;
  reviewerName: string | null;
};
type Me = { id: string; role: StaffRole; name: string };
/** Unsaved changes kept in this browser, so Back, a crash or a closed tab doesn't lose them. */
type Backup = { base: string; at: number; title: string; settings: Settings; body: PostDoc };
type Op = Exclude<PostOp, 'edit'>;

const AUTOSAVE_MS = 3000;
const CONFLICT_HINT = 'Reload';
const OP_DONE: Record<Op, string> = {
  submit: 'Sent for review.',
  publish: 'Published. It reaches the website at the next Publish changes.',
  unpublish: 'Back to draft.',
  trash: 'Moved to the trash.',
  restore: 'Restored as a draft.',
  delete: 'Deleted.',
};

/**
 * The post editor. Drafts save themselves 3 s after the last change; a published post saves only with
 * "Update". Every save carries the version it started from, so two people can't overwrite each other.
 */
export function PostEditor({ post, me, supabaseUrl, catalog }: { post: EditorPost; me: Me; supabaseUrl: string; catalog: PickerCatalog }) {
  const router = useRouter();
  const canEdit = allowed('edit', me, post);
  const autosaves = canEdit && (post.status === 'draft' || post.status === 'review');

  const [title, setTitle] = useState(post.title === UNTITLED ? '' : post.title);
  const [settings, setSettings] = useState<Settings>({
    coverPath: post.coverPath,
    coverAlt: post.coverAlt ?? '',
    productId: post.productId,
    labels: post.labels.join(', '),
    excerpt: post.excerpt ?? '',
    slug: post.slug,
  });
  // The web address follows the title until someone edits it by hand (or the post is published).
  const [slugAuto, setSlugAuto] = useState(() => !post.firstPublishedAt && (post.slug === `post-${post.id.slice(0, 8)}` || post.slug === postSlug(post.title, post.id)));
  const [rev, setRev] = useState(0); // bumps on every change
  const [savedRev, setSavedRev] = useState(0);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [words, setWords] = useState(() => wordCount(post.body));
  const version = useRef(post.updatedAt);
  const inFlight = useRef<Promise<ActionResult> | null>(null);
  const dirty = rev !== savedRev;
  const touch = () => {
    setRev((r) => r + 1);
    setError(null); // a new change tries saving again (e.g. after a dropped connection)
  };

  // Offer back what wasn't saved last time, if the post hasn't changed since (else it would overwrite).
  const backupKey = `jp-post-backup:${post.id}`;
  const [backup, setBackup] = useState<Backup | null>(null);
  useEffect(() => {
    try {
      const b = JSON.parse(localStorage.getItem(backupKey) ?? 'null') as Backup | null;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage exists only after mount
      if (b && b.base === post.updatedAt && canEdit) setBackup(b);
      else localStorage.removeItem(backupKey);
    } catch {}
  }, [backupKey, post.updatedAt, canEdit]);

  const editor = useEditor({
    extensions: postExtensions(supabaseUrl),
    content: post.body,
    editable: canEdit,
    immediatelyRender: false,
    editorProps: { attributes: { class: 'post-body min-h-[420px] px-5 py-4 outline-none', 'aria-label': 'Post text' } },
    onUpdate: ({ editor: e }) => {
      setWords(wordCount(e.getJSON() as PostDoc));
      touch();
    },
  });

  const save = useCallback(async (): Promise<ActionResult> => {
    if (!editor) return { ok: false, error: 'The editor is still loading.' };
    if (inFlight.current) await inFlight.current; // one save at a time
    const startRev = rev;
    const input = {
      title: title.trim() || UNTITLED,
      excerpt: settings.excerpt,
      labels: settings.labels.split(','),
      coverPath: settings.coverPath,
      coverAlt: settings.coverAlt,
      productId: settings.productId,
      slug: settings.slug,
      // Plain data: the editor's own objects (e.g. node settings) can't be sent to a server action as they are.
      body: JSON.parse(JSON.stringify(editor.getJSON())) as PostDoc,
    };
    setSaving(true);
    const p = savePost(post.id, input, version.current).catch(() => ({ ok: false as const, error: 'Could not save. Check your connection; your text is still here.' }));
    inFlight.current = p;
    const r = await p;
    inFlight.current = null;
    setSaving(false);
    if (r.ok) {
      version.current = r.updatedAt;
      setSavedRev(startRev);
      setSavedAt(new Date());
      setError(null);
    } else setError(r.error);
    return r;
  }, [editor, rev, title, settings, post.id]);

  // Keep a copy of unsaved changes in this browser; drop it once everything is saved.
  useEffect(() => {
    if (!canEdit || !editor) return;
    if (!dirty) {
      if (!backup) localStorage.removeItem(backupKey);
      return;
    }
    const t = setTimeout(() => {
      try {
        const b: Backup = { base: version.current, at: Date.now(), title, settings, body: JSON.parse(JSON.stringify(editor.getJSON())) };
        localStorage.setItem(backupKey, JSON.stringify(b));
      } catch {}
    }, 400);
    return () => clearTimeout(t);
  }, [canEdit, editor, dirty, rev, title, settings, backup, backupKey]);

  function restoreBackup(b: Backup) {
    setTitle(b.title);
    setSettings((s) => ({ ...s, ...b.settings })); // a backup from before a field existed keeps that field
    editor?.commands.setContent(b.body);
    setWords(wordCount(b.body));
    setBackup(null);
    touch();
  }
  function discardBackup() {
    localStorage.removeItem(backupKey);
    setBackup(null);
  }

  // Autosave drafts a moment after typing stops.
  useEffect(() => {
    if (!autosaves || !dirty || error) return;
    const t = setTimeout(() => void save(), AUTOSAVE_MS);
    return () => clearTimeout(t);
  }, [autosaves, dirty, error, rev, save]);

  // Warn before leaving with unsaved changes: closing the tab, or a link inside the dashboard.
  useEffect(() => {
    if (!dirty && !saving) return;
    const onUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement).closest('a[href]');
      if (!a || a.getAttribute('target') === '_blank' || e.defaultPrevented) return;
      if (!window.confirm('You have unsaved changes. Leave without saving?')) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener('beforeunload', onUnload);
    document.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('beforeunload', onUnload);
      document.removeEventListener('click', onClick, true);
    };
  }, [dirty, saving]);

  async function runOp(op: Op, opts?: { publishAt?: string }) {
    setBusy(true);
    try {
      if (dirty && canEdit && op !== 'delete' && op !== 'trash') {
        const s = await save();
        if (!s.ok) return;
      }
      const r = await postAction(post.id, op, { ...opts, expectedUpdatedAt: version.current });
      if (!r.ok) return void toast.error(r.error);
      toast.success(OP_DONE[op]);
      setSavedRev(rev); // nothing left to warn about
      if (op === 'delete') router.push('/blog?view=trash');
      else router.refresh();
    } catch {
      toast.error('Something went wrong. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  const saveLine = error ? (
    <span role="alert" className="text-red-600">
      {error}{' '}
      {error.includes(CONFLICT_HINT) && (
        <button type="button" className="font-semibold underline" onClick={() => window.location.reload()}>
          Reload
        </button>
      )}
    </span>
  ) : saving ? (
    'Saving…'
  ) : dirty ? (
    autosaves ? 'Unsaved changes' : 'Unsaved changes: click Update'
  ) : savedAt ? (
    `Saved ${formatShortDateTime(savedAt)}`
  ) : (
    'All changes saved'
  );

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="grid min-w-0 gap-3">
        {backup && (
          <div role="status" className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
            <span className="min-w-0 flex-1">You have changes from {formatShortDateTime(new Date(backup.at))} that weren&apos;t saved.</span>
            <Button type="button" size="sm" onClick={() => restoreBackup(backup)}>
              Restore
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={discardBackup}>
              Discard
            </Button>
          </div>
        )}
        <input
          aria-label="Title"
          value={title}
          maxLength={160}
          disabled={!canEdit}
          placeholder="Post title"
          onChange={(e) => {
            setTitle(e.target.value);
            if (slugAuto) setSettings((s) => ({ ...s, slug: postSlug(e.target.value, post.id) }));
            touch();
          }}
          className="display w-full rounded-xl border border-border bg-card px-5 py-3 text-[26px] outline-none focus:border-primary disabled:opacity-80"
        />
        <div className="rounded-xl border border-border bg-card">
          {editor && <EditorToolbar editor={editor} postId={post.id} />}
          <EditorContent editor={editor} />
        </div>
        <p className="num text-xs text-muted-foreground">
          {words} words · {Math.max(1, Math.round(words / 200))} min read
        </p>
      </div>
      <div className="grid min-w-0 gap-6">
        <PublishBox
          post={post}
          me={me}
          busy={busy || saving}
          canEdit={canEdit}
          autosaves={autosaves}
          dirty={dirty}
          saveLine={saveLine}
          onSave={() => void save().then((r) => r.ok && !autosaves && toast.success('Updated. The website changes at the next Publish changes.'))}
          onOp={runOp}
        />
        <PostSettings
          postId={post.id}
          supabaseUrl={supabaseUrl}
          value={settings}
          catalog={catalog}
          onChange={(patch) => {
            if ('slug' in patch) setSlugAuto(false);
            setSettings((s) => ({ ...s, ...patch }));
            touch();
          }}
          disabled={!canEdit}
          slugLocked={!!post.firstPublishedAt}
        />
      </div>
    </div>
  );
}
