// Product Description and "How to use" are saved as plain text with a few marks, so Excel
// import/export and the website's search keep working:
//   **bold**   *italic*   ***both***   a line starting "- " is a dot, "1. " a number;
//   a blank line starts a new paragraph, a single line break stays a line break.
// The website reads the same format in src/rich-text.js (repo root): keep the two in step.
import type { JSONContent } from '@tiptap/react';

const BULLET = /^\s*[-•*]\s+(.*)$/;
const NUMBER = /^\s*(\d{1,3})[.)]\s+(.*)$/;
const INLINE = /\*\*\*(?=\S)(.+?)(?<=\S)\*\*\*|\*\*(?=\S)(.+?)(?<=\S)\*\*|\*(?=\S)(.+?)(?<=\S)\*/g;

function inline(s: string): JSONContent[] {
  const out: JSONContent[] = [];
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

/** Saved text → the editor's document. */
export function textToDoc(s: string): JSONContent {
  const content: JSONContent[] = [];
  let para = null as JSONContent | null;
  let list = null as JSONContent | null;
  for (const raw of s.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trimEnd();
    const b = line.match(BULLET);
    const n = b ? null : line.match(NUMBER);
    if (b || n) {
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

// Spaces go outside the marks: "** big**" would not read back as bold.
function marked(n: JSONContent): string {
  const t = n.text ?? '';
  const has = (type: string) => !!n.marks?.some((m) => m.type === type);
  const mk = has('bold') && has('italic') ? '***' : has('bold') ? '**' : has('italic') ? '*' : '';
  const [, lead, core, trail] = t.match(/^(\s*)([\s\S]*?)(\s*)$/)!;
  return mk && core ? `${lead}${mk}${core}${mk}${trail}` : t;
}

const inlineText = (nodes: JSONContent[] = [], inList: boolean): string =>
  nodes.map((n) => (n.type === 'hardBreak' ? (inList ? ' ' : '\n') : n.type === 'text' ? marked(n) : inlineText(n.content, inList))).join('');

// ponytail: a list inside a list (Tab in the editor) is saved flat; the website shows one level.
function listLines(list: JSONContent): string[] {
  const start = typeof list.attrs?.start === 'number' ? list.attrs.start : 1;
  let i = 0;
  return (list.content ?? []).flatMap((item) => {
    const kids = item.content ?? [];
    const text = kids.filter((k) => k.type === 'paragraph').map((p) => inlineText(p.content, true).trim()).filter(Boolean).join(' ');
    const line = list.type === 'bulletList' ? `- ${text}` : `${start + i++}. ${text}`;
    return [line, ...kids.filter((k) => k.type === 'bulletList' || k.type === 'orderedList').flatMap(listLines)];
  });
}

/** The editor's document → saved text. */
export function docToText(doc: JSONContent): string {
  const out: string[] = [];
  const walk = (nodes: JSONContent[] = []) => {
    for (const n of nodes) {
      if (n.type === 'bulletList' || n.type === 'orderedList') out.push(listLines(n).join('\n'));
      else if (n.type === 'paragraph') {
        const t = inlineText(n.content, false).trim();
        if (t) out.push(t);
      } else walk(n.content);
    }
  };
  walk(doc.content);
  return out.join('\n\n');
}
