import assert from 'node:assert/strict';
import { test } from 'node:test';
import { describe } from './describe';

const row = (r: Partial<Parameters<typeof describe>[0]>) => ({ action: 'UPDATE', tableName: null, before: null, after: null, subjectName: null, ...r });

test('product changes read as sentences and hide internal columns', () => {
  const s = describe(row({ tableName: 'products', before: { name: 'Gauze', price: '700', updated_at: 'a', slug: 'x' }, after: { name: 'Gauze', price: '650', updated_at: 'b', slug: 'y' } }));
  assert.equal(s, 'Changed product "Gauze": price: 700 → 650');
});

test('staff, links and publishing', () => {
  assert.equal(describe(row({ tableName: 'users', action: 'INSERT', after: { role: 'pharmacist' }, subjectName: 'Asha' })), 'Added Asha as pharmacist');
  assert.equal(describe(row({ tableName: 'users', before: { banned: false }, after: { banned: true }, subjectName: 'Asha' })), 'Changed Asha: deactivated: false → true');
  assert.equal(describe(row({ tableName: 'staff_invites', action: 'INSERT', subjectName: 'Asha' })), 'Created an access link for Asha');
  assert.equal(describe(row({ action: 'site.publish' })), 'Published the changes to the website');
});

test('secrets in a row are never shown', () => {
  const s = describe(row({ tableName: 'staff_invites', before: { token_hash: 'aaa' }, after: { token_hash: 'bbb' }, subjectName: 'Asha' }));
  assert.doesNotMatch(s, /aaa|bbb/);
});

test('blog posts: status changes read as steps, edits never dump the post body', () => {
  const post = { title: 'Winter skin care', status: 'draft', body: { type: 'doc', content: [] }, labels: [] };
  const row = (action: string, before: object | null, after: object | null) => ({ action, tableName: 'blog_posts', before, after, subjectName: null });
  assert.equal(describe(row('INSERT', null, post)), 'Started blog post "Winter skin care"');
  assert.equal(describe(row('UPDATE', post, { ...post, status: 'review' })), 'Sent blog post "Winter skin care" for review');
  assert.equal(describe(row('UPDATE', { ...post, status: 'review' }, { ...post, status: 'published' })), 'Published blog post "Winter skin care"');
  assert.equal(describe(row('UPDATE', { ...post, status: 'published' }, { ...post, status: 'trash' })), 'Moved blog post "Winter skin care" to the trash');
  const edited = describe(row('UPDATE', post, { ...post, body: { type: 'doc', content: [{ type: 'paragraph' }] }, labels: ['Skin'] }));
  assert.equal(edited, 'Edited blog post "Winter skin care" (text, labels)');
  assert.equal(describe(row('DELETE', post, null)), 'Deleted blog post "Winter skin care" for good');
});

test('member discount changes read as sentences', () => {
  assert.equal(describe(row({ tableName: 'settings', before: { member_discount_pct: '5.00', member_discount_on_rx: false }, after: { member_discount_pct: '10.00', member_discount_on_rx: false } })), 'Changed the standard member discount: 5% → 10%');
  assert.equal(describe(row({ tableName: 'settings', before: { member_discount_pct: '10.00', member_discount_on_rx: false }, after: { member_discount_pct: '10.00', member_discount_on_rx: true } })), 'Prescription medicines now get the member discount');
  const P = { try_again: { chance: 40 }, rs10: { chance: 25, amount: 10 }, rs20: { chance: 15, amount: 20 }, rs50: { chance: 10, amount: 50 }, rs100: { chance: 5, amount: 100 }, free_delivery: { chance: 5 } };
  const s = { member_discount_pct: '5.00', member_discount_on_rx: false, lucky_draw_enabled: true };
  assert.equal(
    describe(row({ tableName: 'settings', before: { ...s, lucky_draw_prizes: P }, after: { ...s, lucky_draw_prizes: { ...P, try_again: { chance: 35 }, rs10: { chance: 30, amount: 15 } } } })),
    'Changed the Lucky Draw prizes: Try Again 40% → 35%, Rs. 10 off → Rs. 15 off, Rs. 15 off 25% → 30%'
  );
  assert.equal(describe(row({ tableName: 'settings', before: { ...s, lucky_draw_prizes: P }, after: { ...s, lucky_draw_prizes: P } })), 'Updated the settings');
  assert.equal(describe(row({ tableName: 'categories', before: { name: 'Skin Care', member_discount_pct: null }, after: { name: 'Skin Care', member_discount_pct: '12.00' } })), 'Changed category "Skin Care": member discount: standard → 12%');
  assert.equal(describe(row({ tableName: 'products', before: { name: 'Gauze', discount_eligible: true, member_discount_pct: '8.00' }, after: { name: 'Gauze', discount_eligible: false, member_discount_pct: null } })), 'Changed product "Gauze": member discount: 8% → none');
});

test('home banner: photos added, replaced and removed in words, never file paths', () => {
  const slide = { slot: 'offer', wide_path: null, phone_path: null, alt: '', link: '' };
  const row = (before: object, after: object) => ({ action: 'UPDATE', tableName: 'banner_slides', before, after, subjectName: null });
  const withPhoto = { ...slide, wide_path: 'banner/offer-wide-1' };
  assert.equal(describe(row(slide, withPhoto)), 'Home banner screen "Offer": added a computer photo');
  assert.equal(describe(row(withPhoto, { ...withPhoto, wide_path: 'banner/offer-wide-2', alt: 'Nebulizer offer', link: '/shop/' })), 'Home banner screen "Offer": replaced the computer photo, changed the photo description, now links to /shop/');
  assert.equal(describe(row(withPhoto, slide)), 'Home banner screen "Offer": removed the computer photo');
});

test('member admin actions read as plain sentences', () => {
  assert.equal(describe(row({ action: 'member.deactivate', tableName: 'members', after: { name: 'Sita Gurung' } })), 'Deactivated member Sita Gurung');
  assert.equal(describe(row({ action: 'member.reactivate', tableName: 'members', after: { name: 'Sita Gurung' } })), 'Reactivated member Sita Gurung');
  assert.equal(describe(row({ action: 'member.signout', tableName: 'members', after: { name: 'Sita Gurung' } })), 'Signed out member Sita Gurung everywhere');
  assert.equal(describe(row({ action: 'member.reset_link', tableName: 'members', after: { name: 'Sita Gurung' } })), 'Created a password reset link for member Sita Gurung');
  assert.equal(describe(row({ action: 'member.rx.status', tableName: 'member_prescriptions', after: { rxRef: 'RX-20261224-K7QM', name: 'Sita Gurung', status: 'Verified' } })), 'Marked prescription RX-20261224-K7QM for Sita Gurung as Verified');
  assert.equal(describe(row({ action: 'member.order.approved', tableName: 'member_orders', after: { orderRef: 'JP-20261222-A1B2', name: 'Sita Gurung' } })), 'Approved order #JP-20261222-A1B2 for Sita Gurung');
  assert.equal(describe(row({ action: 'member.order.completed', tableName: 'member_orders', after: { orderRef: 'JP-20261222-A1B2', name: 'Sita Gurung' } })), 'Completed order #JP-20261222-A1B2 for Sita Gurung');
  assert.equal(describe(row({ action: 'member.order.cancelled', tableName: 'member_orders', after: { orderRef: 'JP-20261222-A1B2', name: 'Sita Gurung' } })), 'Cancelled order #JP-20261222-A1B2 for Sita Gurung');
});

test('category photo: added, replaced and removed in words, never file paths', () => {
  const cat = (image_path: string | null) => ({ name: 'Skin Care', image_path });
  const say = (a: string | null, b: string | null) => describe(row({ tableName: 'categories', before: cat(a), after: cat(b) }));
  assert.equal(say(null, 'categories/a/1'), 'Changed category "Skin Care": added a photo');
  assert.equal(say('categories/a/1', 'categories/a/2'), 'Changed category "Skin Care": replaced the photo');
  assert.equal(say('categories/a/1', null), 'Changed category "Skin Care": removed the photo');
});
