import test from 'node:test';
import assert from 'node:assert/strict';
import { renderPost, postText, readingMinutes } from './blog-render.js';

const IMG = 'https://abc.supabase.co/storage/v1/object/public/jaimini-products/blog/1b2c3d4e-0000-4000-8000-000000000001/2c3d4e5f-0000-4000-8000-000000000002-1200.webp';
const txt = (text, marks) => ({ type: 'text', text, ...(marks ? { marks } : {}) });
const p = (...content) => ({ type: 'paragraph', attrs: { textAlign: null }, content });
const doc = (...content) => ({ type: 'doc', content });

test('text is always escaped', () => {
  assert.equal(renderPost(doc(p(txt('<script>alert(1)</script> & "x"')))), '<p>&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;x&quot;</p>');
});

test('formatting, headings, lists, quotes and lines', () => {
  const html = renderPost(
    doc(
      { type: 'heading', attrs: { level: 2, textAlign: 'center' }, content: [txt('Title')] },
      p(txt('B', [{ type: 'bold' }]), txt('I', [{ type: 'italic' }]), txt('U', [{ type: 'underline' }]), txt('S', [{ type: 'strike' }]), { type: 'hardBreak' }),
      { type: 'bulletList', content: [{ type: 'listItem', content: [p(txt('one'))] }] },
      { type: 'orderedList', attrs: { start: 3 }, content: [{ type: 'listItem', content: [p(txt('three'))] }] },
      { type: 'blockquote', content: [p(txt('q'))] },
      { type: 'horizontalRule' },
    )
  );
  assert.equal(
    html,
    '<h2 class="al-center">Title</h2><p><strong>B</strong><em>I</em><u>U</u><s>S</s><br></p><ul><li><p>one</p></li></ul><ol start="3"><li><p>three</p></li></ol><blockquote><p>q</p></blockquote><hr>'
  );
});

test('links: https, mailto and tel only; new-tab links get rel=noopener', () => {
  assert.equal(renderPost(doc(p(txt('who', [{ type: 'link', attrs: { href: 'https://who.int', target: '_blank' } }])))), '<p><a href="https://who.int" target="_blank" rel="noopener nofollow">who</a></p>');
  assert.equal(renderPost(doc(p(txt('call', [{ type: 'link', attrs: { href: 'tel:+9779800000000' } }])))), '<p><a href="tel:+9779800000000">call</a></p>');
  assert.equal(renderPost(doc(p(txt('x', [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }])))), '<p>x</p>');
  assert.equal(renderPost(doc(p(txt('x', [{ type: 'link', attrs: { href: 'https://a.com/"onmouseover="x' } }])))), '<p>x</p>');
});

test('photos: only our own blog photos, as a figure with caption', () => {
  assert.equal(
    renderPost(doc({ type: 'image', attrs: { src: IMG, alt: 'A "cream" jar', title: 'Thick cream' } })),
    `<figure><img src="${IMG}" alt="A &quot;cream&quot; jar" loading="lazy" decoding="async"><figcaption>Thick cream</figcaption></figure>`
  );
  assert.equal(renderPost(doc({ type: 'image', attrs: { src: 'https://evil.example/x.webp', alt: '' } })), '');
  assert.equal(renderPost(doc({ type: 'image', attrs: { src: IMG.replace('/blog/', '/'), alt: '' } })), '');
});

test('videos: YouTube only, through the privacy-mode player', () => {
  assert.equal(
    renderPost(doc({ type: 'youtube', attrs: { src: 'https://youtu.be/dQw4w9WgXcQ' } })),
    '<div class="post-video"><iframe src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ" title="YouTube video" loading="lazy" allow="encrypted-media; picture-in-picture" allowfullscreen></iframe></div>'
  );
  assert.equal(renderPost(doc({ type: 'youtube', attrs: { src: 'https://vimeo.com/1' } })), '');
});

test('tables', () => {
  const cell = (type, t) => ({ type, attrs: { colspan: 2, rowspan: 1 }, content: [p(txt(t))] });
  assert.equal(
    renderPost(doc({ type: 'table', content: [{ type: 'tableRow', content: [cell('tableHeader', 'Dose')] }, { type: 'tableRow', content: [cell('tableCell', '1 tab')] }] })),
    '<div class="post-table"><table><tbody><tr><th colspan="2"><p>Dose</p></th></tr><tr><td colspan="2"><p>1 tab</p></td></tr></tbody></table></div>'
  );
});

test('anything unknown keeps only its text; unknown marks are ignored', () => {
  assert.equal(renderPost(doc({ type: 'iframe', attrs: { src: 'https://evil' }, content: [txt('inner')] })), 'inner');
  assert.equal(renderPost(doc(p(txt('x', [{ type: 'textStyle', attrs: { color: 'red' } }])))), '<p>x</p>');
  assert.equal(renderPost(doc({ type: 'heading', attrs: { level: 1 }, content: [txt('h')] })), '<h2>h</h2>');
  assert.equal(renderPost(null), '');
});

test('plain text and reading time', () => {
  assert.equal(postText(doc(p(txt('Hello')), p(txt('world')))), 'Hello world');
  assert.equal(readingMinutes(doc(p(txt(Array(450).fill('w').join(' '))))), 2);
});
