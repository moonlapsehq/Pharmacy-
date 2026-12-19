import test from 'node:test';
import assert from 'node:assert/strict';
import { pct, readPosts } from '../catalog.mjs';

const post = (o = {}) => ({ slug: 'winter-care', title: 'Winter care', body: { type: 'doc', content: [] }, publishedAt: '2026-12-01T03:15:00Z', ...o });

test('posts with an unsafe web address are skipped (it becomes a folder name)', () => {
  const slugs = readPosts([post(), post({ slug: '../../etc' }), post({ slug: 'a/b' }), post({ slug: 'UPPER' }), post({ slug: '' })]).map((p) => p.slug);
  assert.deepEqual(slugs, ['winter-care']);
});

test('posts without a title or a real date are skipped; newest first', () => {
  const out = readPosts([post({ slug: 'old', publishedAt: '2026-01-01T00:00:00Z' }), post({ slug: 'new' }), post({ slug: 'x', title: '  ' }), post({ slug: 'y', publishedAt: 'soon' })]);
  assert.deepEqual(out.map((p) => p.slug), ['new', 'old']);
});

test('only https cover photos; labels are strings, at most 10', () => {
  const [p] = readPosts([post({ cover: { small: 'http://x/a.webp', large: 'https://x/b.webp' }, labels: ['Skin', 3, '', ...Array(12).fill('L')] })]);
  assert.equal(p.cover, null);
  assert.equal(p.labels.length, 10);
  assert.equal(p.labels[0], 'Skin');
  assert.deepEqual(readPosts(null), []);
});

test('member discount percentages from the feed: only numbers from 0 to 100 are trusted', () => {
  assert.equal(pct(12.5), 12.5);
  assert.equal(pct(0), 0);
  for (const bad of [-1, 101, '10', null, undefined, NaN, Infinity]) assert.equal(pct(bad), undefined, String(bad));
});
