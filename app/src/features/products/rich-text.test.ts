import assert from 'node:assert/strict';
import { test } from 'node:test';
import { docToText, textToDoc } from './rich-text';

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
