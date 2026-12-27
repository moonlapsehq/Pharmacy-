// Product Description and Highlights are saved as plain text with a few marks, so Excel
// import/export and the website's search keep working:
//   **bold**   *italic*   ***both***   [words](https://…) a link;
//   a line starting "- " is a dot, "1. " a number; a line "![what it shows](address)" is a photo;
//   a blank line starts a new paragraph, a single line break stays a line break.
// The website reads the same format in src/rich-text.js (repo root): keep the two in step.
import type { JSONContent } from '@tiptap/react';
import { isAllowedHref } from '@/features/blog/schema';

const BULLET = /^\s*[-•*]\s+(.*)$/;
const NUMBER = /^\s*(\d{1,3})[.)]\s+(.*)$/;
const PHOTO = /^\s*!\[([^\]\n]*)\]\((\S+)\)\s*$/;
const INLINE = /\[([^\]\n]+)\]\((\S+?)\)|\*\*\*(?=\S)(.+?)(?<=\S)\*\*\*|\*\*(?=\S)(.+?)(?<=\S)\*\*|\*(?=\S)(.+?)(?<=\S)\*/g;
type Mark = NonNullable<JSONContent['marks']>[number];

function inline(s: string, marks: Mark[] = []): JSONContent[] {
  const out: JSONContent[] = [];
  const text = (t: string) => t && out.push(marks.length ? { type: 'text', text: t, marks } : { type: 'text', text: t });
  let last = 0;
  for (const m of s.matchAll(INLINE)) {
    text(s.slice(last, m.index));
    if (m[1] !== undefined) {
      if (isAllowedHref(m[2])) out.push(...inline(m[1], [...marks, { type: 'link', attrs: { href: m[2], target: '_blank' } }]));
      else text(m[0]);
    } else {
      const [inner, add] = m[3] ? [m[3], ['bold', 'italic']] : m[4] ? [m[4], ['bold']] : [m[5], ['italic']];
      out.push(...inline(inner, [...marks, ...add.map((type) => ({ type }))]));
    }
    last = m.index + m[0].length;
  }
  text(s.slice(last));
  return out;
}

/** Saved text → the editor's document. */
export function textToDoc(s: string): JSONContent {
  const content: JSONContent[] = [];
  let para = null as JSONContent | null;
  let list = null as JSONContent | null;
  for (const raw of s.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trimEnd();
    const photo = line.match(PHOTO);
    const b = photo ? null : line.match(BULLET);
    const n = photo || b ? null : line.match(NUMBER);
    if (photo) {
      para = list = null;
      content.push({ type: 'image', attrs: { src: photo[2], alt: photo[1] } });
    } else if (b || n) {
      para = null;
      const type = b ? 'bulletList' : 'orderedList';
      if (list?.type !== type) {
        list = { type, content: [] };
        if (n && Number(n[1]) !== 1) list.attrs = { start: Number(n[1]) };
        content.push(list);
      }
      list.content!.push({ type: 'listItem', content: [{ type: 'paragraph', content: inline(b ? b[1] : n![2]) }] });
    } else if (!line.trim()) {
      para = list = null;
    } else {
      list = null;
      if (para) para.content!.push({ type: 'hardBreak' }, ...inline(line));
      else content.push((para = { type: 'paragraph', content: inline(line) }));
    }
  }
  return { type: 'doc', content };
}

const edges = (t: string) => t.match(/^(\s*)([\s\S]*?)(\s*)$/)!;

// Spaces go outside the marks: "** big**" would not read back as bold.
function marked(n: JSONContent): string {
  const t = n.text ?? '';
  const has = (type: string) => !!n.marks?.some((m) => m.type === type);
  const mk = has('bold') && has('italic') ? '***' : has('bold') ? '**' : has('italic') ? '*' : '';
  const [, lead, core, trail] = edges(t);
  return mk && core ? `${lead}${mk}${core}${mk}${trail}` : t;
}

const hrefOf = (n: JSONContent) => (n.type === 'text' ? (n.marks?.find((m) => m.type === 'link')?.attrs?.href as string | undefined) : undefined);
// "(" and ")" would end the address early; the link text can't hold "[" or "]".
const safeHref = (h: string) => (h.startsWith('tel:') ? h.replace(/[()]/g, '') : h.replace(/\(/g, '%28').replace(/\)/g, '%29'));

function inlineText(nodes: JSONContent[] = [], inList: boolean): string {
  let out = '';
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    const href = hrefOf(n);
    if (href && isAllowedHref(href)) {
      // Neighbouring pieces of one link (say "**big** sale") become one [link].
      let words = '';
      for (; i < nodes.length && hrefOf(nodes[i]) === href; i++) words += marked(nodes[i]);
      i--;
      const [, lead, core, trail] = edges(words);
      out += core ? `${lead}[${core.replace(/[[\]]/g, '')}](${safeHref(href)})${trail}` : words;
    } else out += n.type === 'hardBreak' ? (inList ? ' ' : '\n') : n.type === 'text' ? marked(n) : inlineText(n.content, inList);
  }
  return out;
}

const photoLine = (n: JSONContent) => {
  const src = typeof n.attrs?.src === 'string' ? n.attrs.src : '';
  const alt = String(n.attrs?.alt ?? '').replace(/[[\]\n]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200);
  return src && !/[\s()]/.test(src) ? `![${alt}](${src})` : '';
};

// ponytail: a list inside a list (Tab in the editor) is saved flat; the website shows one level.
function listLines(list: JSONContent): string[] {
  const start = typeof list.attrs?.start === 'number' ? list.attrs.start : 1;
  let i = 0;
  return (list.content ?? []).flatMap((item) => {
    const kids = item.content ?? [];
    const text = kids.filter((k) => k.type === 'paragraph').map((p) => inlineText(p.content, true).trim()).filter(Boolean).join(' ');
    const line = !text ? [] : [list.type === 'bulletList' ? `- ${text}` : `${start + i++}. ${text}`];
    return [...line, ...kids.flatMap((k) => (k.type === 'bulletList' || k.type === 'orderedList' ? listLines(k) : k.type === 'image' ? [photoLine(k)].filter(Boolean) : []))];
  });
}

/** The editor's document → saved text. */
export function docToText(doc: JSONContent): string {
  const out: string[] = [];
  const walk = (nodes: JSONContent[] = []) => {
    for (const n of nodes) {
      if (n.type === 'bulletList' || n.type === 'orderedList') {
        const lines = listLines(n).join('\n');
        if (lines) out.push(lines);
      } else if (n.type === 'image') {
        const p = photoLine(n);
        if (p) out.push(p);
      } else if (n.type === 'paragraph') {
        const t = inlineText(n.content, false).trim();
        if (t) out.push(t);
      } else walk(n.content);
    }
  };
  walk(doc.content);
  return out.join('\n\n');
}

/** The photo addresses in a saved text, in order. */
export const photoUrls = (s: string) => s.split(/\r?\n/).flatMap((l) => l.match(PHOTO)?.[2] ?? []);

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
/** A photo uploaded into one product's description: …/jaimini-products/<product>/desc/<photo>-1200.webp (any host: the server checks it). */
export const isDescPhotoOf = (src: string, productId: string) =>
  new RegExp(`/storage/v1/object/public/jaimini-products/${productId}/desc/${UUID}-1200\\.webp$`).test(src);
