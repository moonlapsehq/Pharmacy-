// Product Description and Highlights: plain text with a few marks, so Excel import/export and
// search keep working. The dashboard editor writes it (app/src/features/products/rich-text.ts has
// the same reader: keep the two in step):
//   **bold**   *italic*   ***both***   [words](https://…) a link;
//   a line starting "- " is a dot, "1. " a number; a line "![what it shows](address)" is a photo;
//   a blank line starts a new paragraph, a single line break stays a line break.
// Drawn by blog-render.js, which escapes every text and checks every link and photo address again,
// so nothing typed can become HTML or show a photo from another site.
import { renderPost, postText, isSafeHref } from './blog-render.js';

const BULLET = /^\s*[-•*]\s+(.*)$/;
const NUMBER = /^\s*(\d{1,3})[.)]\s+(.*)$/;
const PHOTO = /^\s*!\[([^\]\n]*)\]\((\S+)\)\s*$/;
const INLINE = /\[([^\]\n]+)\]\((\S+?)\)|\*\*\*(?=\S)(.+?)(?<=\S)\*\*\*|\*\*(?=\S)(.+?)(?<=\S)\*\*|\*(?=\S)(.+?)(?<=\S)\*/g;
// Links to the shop itself (a blog post, say) open in the same tab; others in a new one.
const OWN_SITE = /^https:\/\/(www\.)?jaiminipharmacy\.com(\/|$)/;

function inline(s, marks = []) {
  const out = [];
  const text = (t) => t && out.push(marks.length ? { type: 'text', text: t, marks } : { type: 'text', text: t });
  let last = 0;
  for (const m of s.matchAll(INLINE)) {
    text(s.slice(last, m.index));
    if (m[1] !== undefined) {
      if (isSafeHref(m[2])) out.push(...inline(m[1], [...marks, { type: 'link', attrs: OWN_SITE.test(m[2]) ? { href: m[2] } : { href: m[2], target: '_blank' } }]));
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

/** The text as the blog editor's node tree (paragraphs, dot and number lists, bold, italic). */
export function textToDoc(s) {
  const content = [];
  let para = null;
  let list = null;
  for (const raw of String(s ?? '').replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trimEnd();
    const photo = line.match(PHOTO);
    const b = !photo && line.match(BULLET);
    const n = !photo && !b && line.match(NUMBER);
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
      list.content.push({ type: 'listItem', content: [{ type: 'paragraph', content: inline(b ? b[1] : n[2]) }] });
    } else if (!line.trim()) {
      para = list = null;
    } else {
      list = null;
      if (para) para.content.push({ type: 'hardBreak' }, ...inline(line));
      else content.push((para = { type: 'paragraph', content: inline(line) }));
    }
  }
  return { type: 'doc', content };
}

/** Safe HTML for the product page. */
export const richTextHtml = (s) => renderPost(textToDoc(s));
/** The words only, without the marks (search, Google's description). */
export const richTextPlain = (s) => postText(textToDoc(s)).replace(/\s+/g, ' ').trim();
