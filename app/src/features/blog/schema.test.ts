import assert from 'node:assert/strict';
import { test } from 'node:test';
import { docError, isAllowedHref, isBlogImageUrl, postInput, postSlug, readingMinutes as minutes, youtubeId, type PostDoc } from './schema';

const readingMinutes = (d: object) => minutes(d as PostDoc);

const SB = 'https://abc.supabase.co';
const IMG = `${SB}/storage/v1/object/public/jaimini-products/blog/1b2c3d4e-0000-4000-8000-000000000001/2c3d4e5f-0000-4000-8000-000000000002-1200.webp`;
const txt = (text: string, marks?: object[]) => ({ type: 'text', text, ...(marks ? { marks } : {}) });
const p = (...content: object[]) => ({ type: 'paragraph', attrs: { textAlign: null }, content });
const doc = (...content: object[]) => ({ type: 'doc', content });

const FULL = doc(
  { type: 'heading', attrs: { level: 2, textAlign: 'center' }, content: [txt('Winter skin care')] },
  p(txt('Bold', [{ type: 'bold' }]), txt(' italic', [{ type: 'italic' }, { type: 'underline' }, { type: 'strike' }])),
  p(txt('Call us', [{ type: 'link', attrs: { href: 'tel:+9779800000000', target: null, rel: null, class: null } }])),
  p(txt('Pasted link', [{ type: 'link', attrs: { href: 'https://jaiminipharmacy.com/blog/', target: null, rel: null, class: null, title: 'Our blog' } }])),
  p(txt('Read more', [{ type: 'link', attrs: { href: 'https://who.int', target: '_blank', rel: 'noopener noreferrer nofollow', class: null } }]), { type: 'hardBreak' }),
  { type: 'bulletList', content: [{ type: 'listItem', content: [p(txt('one'))] }] },
  { type: 'orderedList', attrs: { start: 1, type: null }, content: [{ type: 'listItem', content: [p(txt('two'))] }] },
  { type: 'blockquote', content: [p(txt('quote'))] },
  { type: 'horizontalRule' },
  { type: 'image', attrs: { src: IMG, alt: 'A jar of cream', title: 'Caption', width: null, height: null } },
  { type: 'youtube', attrs: { src: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', start: 0, width: 640, height: 480 } },
  {
    type: 'table',
    content: [
      { type: 'tableRow', content: [{ type: 'tableHeader', attrs: { colspan: 1, rowspan: 1, colwidth: null }, content: [p(txt('Dose'))] }] },
      { type: 'tableRow', content: [{ type: 'tableCell', attrs: { colspan: 1, rowspan: 1, colwidth: null }, content: [p(txt('1 tab'))] }] },
    ],
  },
);

test('a document using every allowed node and mark is accepted', () => {
  assert.equal(docError(FULL, SB), null);
  assert.equal(docError(doc(), SB), null);
});

test('anything outside the allowlist is refused', () => {
  const bad: [string, object][] = [
    ['code block', doc({ type: 'codeBlock', content: [txt('x')] })],
    ['raw html node', doc({ type: 'html', attrs: { html: '<script>' } })],
    ['heading level 1', doc({ type: 'heading', attrs: { level: 1, textAlign: null }, content: [txt('x')] })],
    ['javascript link', doc(p(txt('x', [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }])))],
    ['data link', doc(p(txt('x', [{ type: 'link', attrs: { href: 'data:text/html,x' } }])))],
    ['foreign image', doc({ type: 'image', attrs: { src: 'https://evil.example/x.webp', alt: '' } })],
    ['vimeo video', doc({ type: 'youtube', attrs: { src: 'https://vimeo.com/1' } })],
    ['unknown mark', doc(p(txt('x', [{ type: 'textStyle', attrs: { color: 'red' } }])))],
    ['unknown attribute', doc({ type: 'paragraph', attrs: { textAlign: null, onclick: 'x' }, content: [] })],
    ['bad alignment', doc({ type: 'paragraph', attrs: { textAlign: 'justify;color:red' }, content: [] })],
    ['text with content', doc(p({ type: 'text', text: 'x', content: [txt('y')] }))],
    ['not a doc', { type: 'paragraph' }],
  ];
  for (const [name, d] of bad) assert.notEqual(docError(d, SB), null, name);
});

test('very deep or huge documents are refused', () => {
  let deep: object = p(txt('x'));
  for (let i = 0; i < 40; i++) deep = { type: 'blockquote', content: [deep] };
  assert.notEqual(docError(doc(deep), SB), null);
  assert.notEqual(docError(doc(p(txt('x'.repeat(300_000)))), SB), null);
});

test('links: only https, mailto and tel', () => {
  assert.ok(isAllowedHref('https://who.int/x'));
  assert.ok(isAllowedHref('mailto:a@b.np'));
  assert.ok(isAllowedHref('tel:+977-9800000000'));
  for (const h of ['http://x.com', 'javascript:alert(1)', ' JAVASCRIPT:alert(1)', '//evil.com', '/relative', 'data:x', 'https://x.com/"onmouseover="a']) assert.ok(!isAllowedHref(h), h);
});

test('youtube addresses become an id; anything else is null', () => {
  assert.equal(youtubeId('https://youtu.be/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(youtubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=3'), 'dQw4w9WgXcQ');
  assert.equal(youtubeId('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(youtubeId('https://www.youtube.com/shorts/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(youtubeId('https://evil.com/watch?v=dQw4w9WgXcQ'), null);
});

test('blog images must be our own processed photos', () => {
  assert.ok(isBlogImageUrl(IMG, SB));
  assert.ok(!isBlogImageUrl(IMG.replace('-1200', '-999'), SB));
  assert.ok(!isBlogImageUrl(IMG.replace('/blog/', '/'), SB));
  assert.ok(!isBlogImageUrl(IMG.replace(SB, 'https://evil.supabase.co'), SB));
});

test('web address from the title, with a fallback for non-Latin titles', () => {
  const id = '1234abcd-0000-4000-8000-000000000000';
  assert.equal(postSlug('Winter Skin Care!', id), 'winter-skin-care');
  assert.equal(postSlug('मधुमेह', id), 'post-1234abcd');
});

test('reading time: 200 words a minute, at least 1', () => {
  const words = (n: number) => doc(p(txt(Array(n).fill('word').join(' '))));
  assert.equal(readingMinutes(words(450)), 2);
  assert.equal(readingMinutes(words(10)), 1);
  assert.equal(readingMinutes(FULL), 1);
});

test('post input: limits, label clean-up and cover path', () => {
  const schema = postInput(SB);
  const ok = { title: '  Winter care ', excerpt: '', labels: [' Skin ', 'skin', 'Winter', ''], coverPath: null, coverAlt: '', slug: 'Winter Care', body: doc() };
  const v = schema.parse(ok);
  assert.equal(v.title, 'Winter care');
  assert.equal(v.excerpt, null);
  assert.deepEqual(v.labels, ['Skin', 'Winter']);
  assert.equal(v.slug, 'winter-care');
  assert.ok(!schema.safeParse({ ...ok, excerpt: 'x'.repeat(161) }).success);
  assert.ok(!schema.safeParse({ ...ok, title: '' }).success);
  assert.ok(!schema.safeParse({ ...ok, slug: '!!!' }).success);
  assert.ok(!schema.safeParse({ ...ok, labels: Array.from({ length: 11 }, (_, i) => `l${i}`) }).success);
  assert.ok(!schema.safeParse({ ...ok, coverPath: '../../etc/passwd' }).success);
  assert.ok(schema.safeParse({ ...ok, coverPath: 'blog/1b2c3d4e-0000-4000-8000-000000000001/2c3d4e5f-0000-4000-8000-000000000002' }).success);
  assert.ok(!schema.safeParse({ ...ok, body: doc({ type: 'codeBlock' }) }).success);
});

test('docError: built-in object property names are not a way around the allowlist', () => {
  const p = (extra: object) => JSON.parse(JSON.stringify({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'x', ...extra }] }] }));
  assert.ok(docError(JSON.parse('{"type":"doc","content":[{"type":"constructor"}]}'), SB));
  assert.ok(docError(JSON.parse('{"type":"doc","content":[{"type":"toString"}]}'), SB));
  assert.ok(docError(p({ marks: JSON.parse('[{"type":"__proto__"}]') }), SB));
  assert.ok(docError(p({ marks: [{ type: 'link', attrs: { href: 'https://a.com', toString: 'javascript:x' } }] }), SB));
  assert.ok(docError(JSON.parse('{"type":"doc","content":[{"type":"paragraph","attrs":{"constructor":1}}]}'), SB));
});
