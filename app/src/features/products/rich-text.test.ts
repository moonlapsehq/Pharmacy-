import assert from 'node:assert/strict';
import { test } from 'node:test';
import { docToText, isDescPhotoOf, photoUrls, textToDoc } from './rich-text';

const roundTrip = (s: string) => docToText(textToDoc(s));

test('the editor saves back exactly what it opened', () => {
  for (const s of [
    'Plain line',
    'Line one\nLine two',
    'First.\n\nSecond.',
    'A **big** and *soft* and ***both*** toner',
    'Benefits:\n\n- Soft\n- **Bright** skin\n\nDone',
    '1. Wash\n2. Dry',
    '3. Third\n4. Fourth',
  ])
    assert.equal(roundTrip(s), s);
});

test('old text with single line breaks before a list still opens and saves cleanly', () => {
  assert.equal(roundTrip('Benefits:\n- Soft\nDone'), 'Benefits:\n\n- Soft\n\nDone');
});

test('marks wrap the words, not the spaces around them', () => {
  const doc = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'A' }, { type: 'text', text: ' big ', marks: [{ type: 'bold' }] }, { type: 'text', text: 'toner' }] }] };
  assert.equal(docToText(doc), 'A **big** toner');
});

test('a pasted list inside a list is saved flat, numbers kept in order', () => {
  const li = (t: string, more: object[] = []) => ({ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: t }] }, ...more] });
  const doc = { type: 'doc', content: [{ type: 'orderedList', content: [li('Wash', [{ type: 'bulletList', content: [li('warm water')] }]), li('Dry')] }] };
  assert.equal(docToText(doc), '1. Wash\n- warm water\n2. Dry');
});

test('an empty editor saves an empty text', () => {
  assert.equal(docToText({ type: 'doc', content: [{ type: 'paragraph' }] }), '');
});

const PID = '1b2c3d4e-0000-4000-8000-000000000001';
const SRC = `https://db.example.com/storage/v1/object/public/jaimini-products/${PID}/desc/2c3d4e5f-0000-4000-8000-000000000002-1200.webp`;

test('links and photos save back exactly what they opened', () => {
  for (const s of [
    'Read [our winter guide](https://jaiminipharmacy.com/blog/winter-care/) first.',
    'A [**big** sale](https://example.com/x) today',
    '- See [the blog](https://jaiminipharmacy.com/blog/)\n- Call [us](tel:+9779768835880)',
    `Size chart:\n\n![Size chart, S to XXL](${SRC})\n\nPick your size.`,
  ])
    assert.equal(roundTrip(s), s);
});

test('a bad link address stays plain text, never a link', () => {
  const doc = textToDoc('Click [here](javascript:alert(1)) now');
  assert.equal(JSON.stringify(doc).includes('"link"'), false);
  assert.equal(roundTrip('Click [here](http://plain.example) now'), 'Click [here](http://plain.example) now');
});

test('pieces of one link join into one; brackets and parentheses are made safe', () => {
  const l = { type: 'link', attrs: { href: 'https://e.com/a_(b)' } };
  const doc = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'big', marks: [{ type: 'bold' }, l] }, { type: 'text', text: ' [sale] ', marks: [l] }, { type: 'text', text: 'now' }] }] };
  assert.equal(docToText(doc), '[**big** sale](https://e.com/a_%28b%29) now');
});

test('a photo is its own line; a photo inside a list item goes after it; empty dots are dropped', () => {
  const img = { type: 'image', attrs: { src: SRC, alt: 'Chart [v2]\nnew' } };
  const li = (t: string, more: object[] = []) => ({ type: 'listItem', content: [{ type: 'paragraph', content: t ? [{ type: 'text', text: t }] : [] }, ...more] });
  const doc = { type: 'doc', content: [{ type: 'bulletList', content: [li('Soft', [img]), li('')] }] };
  assert.equal(docToText(doc), `- Soft\n![Chart v2 new](${SRC})`);
  assert.equal(docToText({ type: 'doc', content: [{ type: 'bulletList', content: [li('')] }] }), '');
});

test('photoUrls finds photo lines; isDescPhotoOf accepts only this product’s description photos', () => {
  assert.deepEqual(photoUrls(`Hi\n![a](${SRC})\n![b](https://evil.example/x.webp)`), [SRC, 'https://evil.example/x.webp']);
  assert.equal(isDescPhotoOf(SRC, PID), true);
  assert.equal(isDescPhotoOf(SRC, '9b2c3d4e-0000-4000-8000-000000000009'), false);
  assert.equal(isDescPhotoOf(SRC.replace('-1200', '-600'), PID), false);
  assert.equal(isDescPhotoOf(SRC.replace('/desc/', '/'), PID), false);
});
