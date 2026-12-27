import test from 'node:test';
import assert from 'node:assert/strict';
import { richTextHtml, richTextPlain } from './rich-text.js';

test('old plain descriptions look as before: lines stay lines, nothing else added', () => {
  assert.equal(richTextHtml('Line one\nLine two'), '<p>Line one<br>Line two</p>');
  assert.equal(richTextHtml('First.\n\nSecond.'), '<p>First.</p><p>Second.</p>');
  assert.equal(richTextHtml(''), '');
  assert.equal(richTextHtml('5*2 tablets, 10% off * all'), '<p>5*2 tablets, 10% off * all</p>');
});

test('bold, italic and both', () => {
  assert.equal(richTextHtml('A **big** and *soft* and ***both*** toner'), '<p>A <strong>big</strong> and <em>soft</em> and <strong><em>both</em></strong> toner</p>');
  assert.equal(richTextHtml(' **Mamaearth Toner**. Enriched'), '<p> <strong>Mamaearth Toner</strong>. Enriched</p>');
});

test('dot and number lists, a list ends at a plain line or a blank line', () => {
  assert.equal(richTextHtml('Benefits:\n- Soft\n- **Bright**\nDone'), '<p>Benefits:</p><ul><li><p>Soft</p></li><li><p><strong>Bright</strong></p></li></ul><p>Done</p>');
  assert.equal(richTextHtml('1. Wash\n2. Dry'), '<ol><li><p>Wash</p></li><li><p>Dry</p></li></ol>');
  assert.equal(richTextHtml('3. Third\n4. Fourth'), '<ol start="3"><li><p>Third</p></li><li><p>Fourth</p></li></ol>');
  assert.equal(richTextHtml('- a\n1. b'), '<ul><li><p>a</p></li></ul><ol><li><p>b</p></li></ol>');
});

test('nothing typed becomes HTML', () => {
  assert.equal(richTextHtml('<script>alert(1)</script> **<b>x</b>**'), '<p>&lt;script&gt;alert(1)&lt;/script&gt; <strong>&lt;b&gt;x&lt;/b&gt;</strong></p>');
  assert.equal(richTextHtml('- <img src=x onerror=alert(1)>'), '<ul><li><p>&lt;img src=x onerror=alert(1)&gt;</p></li></ul>');
});

test('plain words for search and Google drop the marks', () => {
  assert.equal(richTextPlain('A **big**\n- *soft*\n1. dry'), 'A big soft dry');
});

const PID = '1b2c3d4e-0000-4000-8000-000000000001';
const SRC = `https://db.example.com/storage/v1/object/public/jaimini-products/${PID}/desc/2c3d4e5f-0000-4000-8000-000000000002-1200.webp`;

test('links: own-site links stay in the tab, others open a new one; unsafe ones stay text', () => {
  const html = richTextHtml('Read [our guide](https://jaiminipharmacy.com/blog/winter/) or [**WHO**](https://who.int/x). [bad](javascript:alert(1))');
  assert.match(html, /<a href="https:\/\/jaiminipharmacy\.com\/blog\/winter\/">our guide<\/a>/);
  assert.match(html, /<a href="https:\/\/who\.int\/x" target="_blank" rel="noopener nofollow"><strong>WHO<\/strong><\/a>|<strong><a href="https:\/\/who\.int\/x" target="_blank" rel="noopener nofollow">WHO<\/a><\/strong>/);
  assert.ok(!html.includes('javascript:') || html.includes('[bad](javascript:alert(1))'));
  assert.ok(!/href="javascript/.test(html));
});

test('photos: only our own description photos, with a small copy for phones; others dropped', () => {
  const html = richTextHtml(`Chart:\n\n![Size chart "S–XXL"](${SRC})\n\n![x](https://evil.example/a-1200.webp)\n\n![y](${SRC.replace('/desc/', '/blog/')})`);
  assert.equal((html.match(/<img /g) ?? []).length, 1);
  assert.ok(html.includes(`srcset="${SRC.replace('-1200', '-600')} 600w, ${SRC} 1200w"`));
  assert.ok(html.includes('alt="Size chart &quot;S–XXL&quot;"'));
  assert.ok(!html.includes('evil.example'));
  assert.equal(richTextPlain(`Chart\n\n![Size chart](${SRC})\n\nSee [the blog](https://jaiminipharmacy.com/blog/)`), 'Chart See the blog');
});
