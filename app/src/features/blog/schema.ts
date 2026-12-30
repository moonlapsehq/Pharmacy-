// Blog post rules, shared by server and browser. The body is the editor's JSON; every save is
// checked against this allowlist, so a crafted request can't store a script, a bad link or a
// foreign image. The website renders the same JSON with its own allowlist (src/blog-render.js).
import { z } from 'zod';
import { slugify } from '@/features/products/schema';

export type PostMark = { type: string; attrs?: Record<string, unknown> };
export type PostDoc = { type: string; attrs?: Record<string, unknown>; content?: PostDoc[]; text?: string; marks?: PostMark[] };

export const EMPTY_DOC: PostDoc = { type: 'doc', content: [] };
export const UNTITLED = 'Untitled post';
const MAX_DOC_CHARS = 200_000;
const MAX_DEPTH = 20;

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const COVER_PATH = new RegExp(`^blog/${UUID}/${UUID}$`);
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Links may only open web pages (https), email or a phone call. */
export const isAllowedHref = (href: string) => /^(https:\/\/[^\s"'<>`]+|mailto:[^\s"'<>`]+|tel:[+0-9() -]{3,30})$/.test(href);

/** Our own processed blog photo: …/jaimini-products/blog/<post>/<photo>-(600|1200).webp */
export const isBlogImageUrl = (src: string, supabaseUrl: string) =>
  new RegExp(`^${escapeRe(supabaseUrl)}/storage/v1/object/public/jaimini-products/blog/${UUID}/${UUID}-(600|1200)\\.webp$`).test(src);

const YT_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be', 'youtube-nocookie.com', 'www.youtube-nocookie.com']);
/** The 11-character video id from any usual YouTube address, or null. */
export function youtubeId(src: string): string | null {
  let u: URL;
  try {
    u = new URL(src);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' || !YT_HOSTS.has(u.hostname)) return null;
  const id = u.hostname === 'youtu.be' ? u.pathname.slice(1) : (u.searchParams.get('v') ?? u.pathname.match(/^\/(?:embed|shorts)\/([^/]+)/)?.[1] ?? '');
  return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
}

type Check = (v: unknown) => boolean;
const nil = (v: unknown) => v === null || v === undefined;
const align: Check = (v) => nil(v) || v === 'left' || v === 'center' || v === 'right';
const count: Check = (v) => nil(v) || (Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 10_000);
const short = (max: number): Check => (v) => nil(v) || (typeof v === 'string' && v.length <= max);
type Spec = { attrs?: Record<string, Check>; required?: string[]; content?: boolean };

function specs(supabaseUrl: string): { nodes: Record<string, Spec>; marks: Record<string, Spec> } {
  const cell: Spec = { attrs: { colspan: count, rowspan: count, colwidth: (v) => nil(v) || (Array.isArray(v) && v.every(count)) }, content: true };
  return {
    nodes: {
      doc: { content: true },
      paragraph: { attrs: { textAlign: align }, content: true },
      heading: { attrs: { level: (v) => v === 2 || v === 3 || v === 4, textAlign: align }, required: ['level'], content: true },
      bulletList: { content: true },
      orderedList: { attrs: { start: count, type: (v) => nil(v) || ['1', 'a', 'A', 'i', 'I'].includes(v as string) }, content: true },
      listItem: { content: true },
      blockquote: { content: true },
      horizontalRule: {},
      hardBreak: {},
      image: {
        attrs: { src: (v) => typeof v === 'string' && isBlogImageUrl(v, supabaseUrl), alt: short(200), title: short(200), width: count, height: count },
        required: ['src'],
      },
      youtube: { attrs: { src: (v) => typeof v === 'string' && youtubeId(v) !== null, start: count, width: count, height: count }, required: ['src'] },
      table: { content: true },
      tableRow: { content: true },
      tableHeader: cell,
      tableCell: cell,
    },
    marks: {
      bold: {},
      italic: {},
      underline: {},
      strike: {},
      link: { attrs: { href: (v) => typeof v === 'string' && isAllowedHref(v), target: (v) => nil(v) || v === '_blank', rel: short(100), class: nil, title: short(200) }, required: ['href'] },
    },
  };
}

// Lookups by a name from the document: only the object's own keys, never built-ins like "constructor".
const own = <T>(o: Record<string, T> | undefined, k: string): T | undefined => (o && Object.hasOwn(o, k) ? o[k] : undefined);

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function attrsError(spec: Spec, attrs: unknown, what: string): string | null {
  if (attrs === undefined) return spec.required?.length ? `${what} is missing ${spec.required[0]}` : null;
  if (!isObj(attrs)) return `${what} has bad settings`;
  for (const [k, v] of Object.entries(attrs)) if (!own(spec.attrs, k)?.(v)) return `${what} has a setting that isn't allowed (${k})`;
  for (const k of spec.required ?? []) if (nil(attrs[k])) return `${what} is missing ${k}`;
  return null;
}

/** Why this document can't be saved, or null when it's fine. */
export function docError(doc: unknown, supabaseUrl: string): string | null {
  if (!isObj(doc) || doc.type !== 'doc') return 'The post body is not valid.';
  if (JSON.stringify(doc).length > MAX_DOC_CHARS) return 'The post is too long. Split it into two posts.';
  const { nodes, marks } = specs(supabaseUrl);

  const walk = (n: unknown, depth: number): string | null => {
    if (depth > MAX_DEPTH) return 'The post has too many levels of nesting.';
    if (!isObj(n) || typeof n.type !== 'string') return 'The post body is not valid.';
    if (n.type === 'text') {
      for (const k of Object.keys(n)) if (k !== 'type' && k !== 'text' && k !== 'marks') return 'The post body is not valid.';
      if (typeof n.text !== 'string') return 'The post body is not valid.';
      if (n.marks === undefined) return null;
      if (!Array.isArray(n.marks)) return 'The post body is not valid.';
      for (const m of n.marks) {
        const spec = isObj(m) && typeof m.type === 'string' ? own(marks, m.type) : undefined;
        if (!spec) return `This formatting isn't allowed (${isObj(m) ? String(m.type) : '?'}).`;
        const e = attrsError(spec, m.attrs, m.type === 'link' ? 'A link' : 'Some formatting');
        if (e) return `${e}. Links must start with https://, mailto: or tel:.`;
      }
      return null;
    }
    const spec = own(nodes, n.type);
    if (!spec) return `This part of the post isn't allowed (${n.type}).`;
    for (const k of Object.keys(n)) if (k !== 'type' && k !== 'attrs' && k !== 'content') return 'The post body is not valid.';
    const e = attrsError(spec, n.attrs, n.type === 'image' ? 'A photo' : n.type === 'youtube' ? 'A video' : `A ${n.type}`);
    if (e) return `${e}.`;
    if (n.content === undefined) return null;
    if (!spec.content || !Array.isArray(n.content)) return 'The post body is not valid.';
    for (const c of n.content) {
      const ce = walk(c, depth + 1);
      if (ce) return ce;
    }
    return null;
  };
  return walk(doc, 0);
}

/** All the words in the post, for counting. */
export function docText(n: PostDoc): string {
  if (n.type === 'text') return n.text ?? '';
  return (n.content ?? []).map(docText).join(' ');
}
export const wordCount = (doc: PostDoc) => docText(doc).split(/\s+/).filter(Boolean).length;
export const readingMinutes = (doc: PostDoc) => Math.max(1, Math.round(wordCount(doc) / 200));

const toSlug = (s: string) => slugify(s).slice(0, 80).replace(/-+$/, '');
/** Web address from the title; a title in Nepali letters only gets post-<id>. */
export const postSlug = (title: string, id: string) => toSlug(title) || `post-${id.slice(0, 8)}`;

/** Trimmed, no blanks, no repeats (Skin and skin are the same label). */
export const cleanLabels = (labels: string[]) => {
  const seen = new Set<string>();
  return labels.map((l) => l.trim().replace(/\s+/g, ' ')).filter((l) => l && !seen.has(l.toLowerCase()) && seen.add(l.toLowerCase()));
};

export const postInput = (supabaseUrl: string) =>
  z.object({
    title: z.string().trim().min(1, 'Enter a title.').max(160, 'Keep the title under 160 characters.'),
    excerpt: z
      .string()
      .trim()
      .max(160, 'Keep the search description under 160 characters.')
      .transform((v) => v || null),
    labels: z
      .array(z.string())
      .transform(cleanLabels)
      .pipe(z.array(z.string().max(40, 'Keep each label under 40 characters.')).max(10, 'Use up to 10 labels.')),
    coverPath: z.string().regex(COVER_PATH, 'The cover photo is not valid.').nullable(),
    // The product this post is about (optional). Undefined keeps what is saved, e.g. from an old browser backup.
    productId: z.uuid('Pick the related product again.').nullable().optional(),
    coverAlt: z
      .string()
      .trim()
      .max(200, 'Keep the photo description under 200 characters.')
      .transform((v) => v || null),
    slug: z
      .string()
      .transform(toSlug)
      .pipe(z.string().min(1, 'Enter a web address using English letters or numbers.')),
    body: z.custom<PostDoc>().superRefine((v, ctx) => {
      const e = docError(v, supabaseUrl);
      if (e) ctx.addIssue({ code: 'custom', message: e });
    }),
  });

export type PostInput = z.input<ReturnType<typeof postInput>>;
export type PostData = z.output<ReturnType<typeof postInput>>;

/** The blog list's filters, from the address bar (bad values fall back to defaults). */
export const POST_VIEWS = ['all', 'draft', 'review', 'scheduled', 'live', 'trash'] as const;
export type PostView = (typeof POST_VIEWS)[number];
export const PostListQuery = z.object({
  view: z.enum(POST_VIEWS).catch('all'),
  q: z.string().trim().max(100).catch(''),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
});
export type PostListQuery = z.output<typeof PostListQuery>;
export const postListHref = (q: Partial<PostListQuery>) => {
  const sp = new URLSearchParams();
  if (q.view && q.view !== 'all') sp.set('view', q.view);
  if (q.q) sp.set('q', q.q);
  if (q.page && q.page > 1) sp.set('page', String(q.page));
  const s = sp.toString();
  return s ? `/blog?${s}` : '/blog';
};
