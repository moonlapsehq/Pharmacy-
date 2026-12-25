// Product Description and "How to use": plain text with a few marks, so Excel import/export and
// search keep working. The dashboard editor writes it (app/src/features/products/rich-text.ts has
// the same reader: keep the two in step):
//   **bold**   *italic*   ***both***   a line starting "- " is a dot, "1. " a number;
//   a blank line starts a new paragraph, a single line break stays a line break.
// Drawn by blog-render.js, which escapes every text, so nothing typed can become HTML.
import { renderPost, postText } from './blog-render.js';

const BULLET = /^\s*[-•*]\s+(.*)$/;
const NUMBER = /^\s*(\d{1,3})[.)]\s+(.*)$/;
const INLINE = /\*\*\*(?=\S)(.+?)(?<=\S)\*\*\*|\*\*(?=\S)(.+?)(?<=\S)\*\*|\*(?=\S)(.+?)(?<=\S)\*/g;

function inline(s) {
  const out = [];
  let last = 0;
  for (const m of s.matchAll(INLINE)) {
    if (m.index > last) out.push({ type: 'text', text: s.slice(last, m.index) });
    const [text, marks] = m[1] ? [m[1], ['bold', 'italic']] : m[2] ? [m[2], ['bold']] : [m[3], ['italic']];
    out.push({ type: 'text', text, marks: marks.map((type) => ({ type })) });
    last = m.index + m[0].length;
  }
  if (last < s.length) out.push({ type: 'text', text: s.slice(last) });
  return out;
}

/** The text as the blog editor's node tree (paragraphs, dot and number lists, bold, italic). */
export function textToDoc(s) {
  const content = [];
  let para = null;
  let list = null;
  for (const raw of String(s ?? '').replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trimEnd();
    const b = line.match(BULLET);
    const n = !b && line.match(NUMBER);
    if (b || n) {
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
