// The blog: writing with autosave, photos, the leave-page warning, two people editing at once,
// review → publish (and a forged publish by staff), scheduling, the feed, trash and delete.
import fs from 'node:fs';
import path from 'node:path';
import { BASE as B, FIXTURES as FX, OWNER_EMAIL, ROOT, check, password, launch, watch, createOwner, join, toast, confirm, run } from './helpers.mjs';

const SHOTS = path.join(ROOT, '.superpowers', 'sdd', 'blog-build-plan', 'shots');
const saved = (page) => page.getByText(/^Saved \d/).waitFor({ timeout: 20000 }).then(() => true, () => false);
const status = (page) => page.locator('[aria-live=polite]').first().textContent().catch(() => '?');
const feed = () => fetch(`${B}/api/catalog`, { headers: { authorization: `Bearer ${process.env.CATALOG_TOKEN}` } }).then((r) => r.json());
const nepalTomorrow = () => new Date(Date.now() + 24 * 3600_000 + (5 * 60 + 45) * 60_000).toISOString().slice(0, 16);

/** The owner adds a team member; returns their signed-in page. */
async function addMember(browser, owner, errors, name, email, role) {
  await owner.goto(B + '/staff');
  await owner.getByRole('button', { name: 'Add staff' }).click();
  await owner.fill('#staff-name', name);
  await owner.fill('#staff-email', email);
  if (role !== 'Staff') {
    await owner.click('#staff-role');
    await owner.getByRole('option', { name: role }).click();
  }
  await owner.click('text=Add and get link');
  const link = await owner.locator('input[aria-label="Access link"]').inputValue({ timeout: 15000 });
  await owner.keyboard.press('Escape');
  const page = await (await browser.newContext()).newPage();
  watch(page, role, errors);
  await join(page, link, email, password());
  return page;
}

run(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const browser = await launch();
  const errors = [];
  const owner = await (await browser.newContext()).newPage();
  watch(owner, 'owner', errors);
  await join(owner, createOwner(), OWNER_EMAIL, password());
  const staff = await addMember(browser, owner, errors, 'E2E Writer', 'writer.e2e@moonlapse.test', 'Staff');
  const pharm = await addMember(browser, owner, errors, 'E2E Pharmacist', 'pharm.e2e@moonlapse.test', 'Pharmacist');

  const anon = await (await browser.newContext()).newPage();
  await anon.goto(B + '/blog');
  check('anonymous /blog goes to login', anon.url().endsWith('/login'), anon.url());

  // Staff starts a post; it saves itself.
  check('staff nav has Blog', /Blog/.test(await staff.locator('nav').first().textContent()));
  await staff.goto(B + '/blog');
  await staff.getByRole('button', { name: 'New post' }).first().click();
  await staff.waitForURL(/\/blog\/[0-9a-f-]{36}$/);
  const postUrl = staff.url();
  await staff.getByLabel('Title').fill('E2E Winter skin care');
  await staff.locator('.post-body').click();
  await staff.keyboard.type('Dry air pulls water from the skin. Short warm showers and a thick moisturiser help.');
  check('autosave: draft saves itself', await saved(staff), await status(staff));

  // Leaving with unsaved changes asks first.
  await staff.locator('.post-body').click();
  await staff.keyboard.type(' More.');
  let asked = '';
  staff.once('dialog', (d) => ((asked = d.message()), d.dismiss()));
  await staff.locator('nav').first().getByRole('link', { name: 'Products' }).click();
  await staff.waitForTimeout(500);
  check('leaving with unsaved changes asks first', /unsaved/.test(asked) && staff.url() === postUrl, `${asked} ${staff.url()}`);
  check('then it saves', await saved(staff), await status(staff));

  // A dropped connection: the save fails, and autosave picks up again once it's back.
  await staff.context().setOffline(true);
  await staff.locator('.post-body').click();
  await staff.keyboard.type(' Offline.');
  check('offline: the save fails visibly', await staff.getByText(/Could not save/).waitFor({ timeout: 20000 }).then(() => true, () => false));
  await staff.context().setOffline(false);
  await staff.keyboard.type(' Back.');
  check('online again: autosave resumes', await saved(staff), await status(staff));

  // A photo in the text: uploaded, cleaned, described.
  await staff.locator('.post-body').click();
  await staff.keyboard.press('End');
  await staff.setInputFiles('[data-testid=body-photo-input]', FX + 'good.jpg');
  await staff.fill('#prompt-alt', 'A jar of moisturiser');
  await staff.fill('#prompt-caption', 'A thick cream works best');
  await staff.getByRole('dialog').getByRole('button', { name: 'Add photo' }).click();
  const photo = staff.locator('.post-body img');
  await photo.waitFor({ timeout: 30000 });
  const photoSrc = await photo.getAttribute('src');
  check('photo goes in the text from our own storage', /\/jaimini-products\/blog\/[0-9a-f-]+\/[0-9a-f-]+-1200\.webp$/.test(photoSrc ?? ''), photoSrc);
  check('photo saved', await saved(staff));

  // Search description stops at 160; labels are cleaned.
  await staff.locator('#excerpt').pressSequentially('x'.repeat(165));
  const exLen = (await staff.inputValue('#excerpt')).length;
  check('search description stops at 160 characters', exLen === 160, String(exLen));
  await staff.fill('#excerpt', 'Simple steps to protect dry skin in winter.');
  await staff.fill('#labels', 'Skin care, skin care, Winter');
  check('labels and description saved', await saved(staff));
  await staff.screenshot({ path: path.join(SHOTS, 'editor-1280.png'), fullPage: true });

  // Two tabs on the same post: the second save is refused instead of overwriting.
  const other = await staff.context().newPage();
  await other.goto(postUrl);
  await other.getByLabel('Title').fill('E2E Winter skin care tips');
  await other.getByRole('button', { name: 'Save draft' }).click();
  check('second tab saves', await saved(other));
  await staff.locator('.post-body').click();
  await staff.keyboard.type(' Drink water.');
  const conflict = await staff.getByRole('alert').filter({ hasText: 'Someone else changed this post' }).waitFor({ timeout: 20000 }).then(() => true, () => false);
  check('the older tab is refused, not overwritten', conflict);
  await other.close();
  staff.once('dialog', (d) => d.accept());
  await staff.reload();
  check('reload shows the other tab’s title', (await staff.getByLabel('Title').inputValue()) === 'E2E Winter skin care tips');

  // Staff can't publish: no button, and a forged request is refused by the server.
  check('staff sees no Publish button', (await staff.getByRole('button', { name: 'Publish now' }).count()) === 0);
  const req = staff.waitForRequest((r) => r.method() === 'POST' && !!r.headers()['next-action']);
  await staff.getByRole('button', { name: 'Send for review' }).click();
  const sent = await req;
  check('send for review', await toast(staff, /Sent for review/));
  const forged = await staff.evaluate(
    async ({ url, headers, body }) => (await fetch(url, { method: 'POST', headers, body })).text(),
    { url: sent.url(), headers: { 'next-action': sent.headers()['next-action'], 'content-type': sent.headers()['content-type'], accept: 'text/x-component' }, body: sent.postData().replace('"submit"', '"publish"') }
  );
  check('a forged publish by staff is refused by the server', /can.t do that with this post/.test(forged), forged.slice(-200));

  // The pharmacist reviews and publishes.
  await pharm.goto(B + '/');
  check('pharmacist overview shows a post waiting', /1 waiting for review/.test(await pharm.textContent('main')));
  await pharm.goto(B + '/blog?view=review');
  await pharm.getByRole('link', { name: 'E2E Winter skin care tips' }).click();
  await pharm.waitForURL(postUrl);
  await pharm.getByLabel('Title').waitFor();
  // The writer changes the post while the pharmacist has it open: publishing the unseen version is refused.
  await staff.goto(postUrl);
  await staff.locator('.post-body').click();
  await staff.keyboard.press('End');
  await staff.keyboard.type(' Late change.');
  check('writer edits while it waits for review', await saved(staff), await status(staff));
  await pharm.getByRole('button', { name: 'Publish now' }).click();
  check('publishing a version the pharmacist has not seen is refused', await toast(pharm, /Someone else changed this post/));
  await pharm.reload();
  check('after reloading, the pharmacist sees the change', (await pharm.locator('.post-body').textContent()).includes('Late change.'));
  await pharm.getByRole('button', { name: 'Publish now' }).click();
  check('pharmacist publishes', await toast(pharm, /Published/));
  await pharm.locator('main header').getByText('Published', { exact: true }).waitFor({ timeout: 15000 }).catch(() => {});
  const box = await pharm.textContent('main');
  check('published, reviewed by the pharmacist', /Reviewed by E2E Pharmacist\./.test(box) && /Published \d/.test(box), box.slice(0, 600));
  check('web address followed the title', (await pharm.inputValue('#slug')) === 'e2e-winter-skin-care-tips', await pharm.inputValue('#slug'));
  check('web address locks once published', await pharm.locator('#slug').isDisabled());

  // Editing the live post (no autosave there): Back and Forward keep the unsaved text, and a tab that
  // was closed or crashed gets it offered back from this browser's copy.
  await pharm.locator('.post-body').click();
  await pharm.keyboard.press('End');
  await pharm.keyboard.type(' Pharmacist note.');
  await pharm.waitForTimeout(800);
  await pharm.goBack();
  await pharm.waitForURL(/view=review/);
  await pharm.goForward();
  await pharm.waitForURL(postUrl);
  await pharm.locator('.post-body').waitFor();
  check('Back and Forward keep the unsaved text', (await pharm.locator('.post-body').textContent()).includes('Pharmacist note.'));
  const tab2 = await pharm.context().newPage();
  await tab2.goto(postUrl);
  const offer = tab2.getByRole('button', { name: 'Restore' });
  check('a reopened tab offers the unsaved changes back', await offer.waitFor({ timeout: 10000 }).then(() => true, () => false));
  await offer.click().catch(() => {});
  check('restore brings the text back', (await tab2.locator('.post-body').textContent()).includes('Pharmacist note.'));
  await tab2.getByRole('button', { name: 'Update' }).click();
  check('restored text saves', await toast(tab2, /Updated/));
  await tab2.close();
  pharm.once('dialog', (d) => d.accept()); // the old tab still has its unsaved copy: leave it
  await pharm.reload();
  await pharm.locator('.post-body').waitFor();
  check('no restore offer once saved', (await pharm.getByRole('button', { name: 'Restore' }).count()) === 0 && (await pharm.locator('.post-body').textContent()).includes('Pharmacist note.'));

  // Staff can only read a published post.
  await staff.goto(postUrl);
  check('staff sees a published post read-only', (await staff.getByLabel('Title').isDisabled()) && /Only a pharmacist or the owner/.test(await staff.textContent('main')));

  // The feed has the live post (and its photo), with no staff names.
  let data = await feed();
  const live = data.posts?.find((p) => p.slug === 'e2e-winter-skin-care-tips');
  check('feed has the published post', !!live && live.reviewerName === 'E2E Pharmacist' && JSON.stringify(live.body).includes(photoSrc), JSON.stringify(data.posts?.map((p) => p.slug)));
  check('feed leaves out staff names', !JSON.stringify(data.posts).includes('E2E Writer'));

  // The owner changes the live post: the pharmacist didn't review that version, so their line goes.
  await owner.goto(postUrl);
  await owner.locator('.post-body').click();
  await owner.keyboard.press('End');
  await owner.keyboard.type(' Owner note.');
  await owner.getByRole('button', { name: 'Update' }).click();
  await toast(owner, /Updated/);
  await owner.reload();
  check('an edit by someone else removes "Reviewed by"', !/Reviewed by E2E Pharmacist/.test(await owner.textContent('main')));
  data = await feed();
  check('…and the website line too', data.posts.find((x) => x.slug === 'e2e-winter-skin-care-tips')?.reviewerName === null, JSON.stringify(data.posts.map((x) => x.reviewerName)));

  // A scheduled post waits; it isn't in the feed yet.
  await pharm.goto(B + '/blog');
  await pharm.getByRole('button', { name: 'New post' }).first().click();
  await pharm.waitForURL(/\/blog\/[0-9a-f-]{36}$/);
  const schedUrl = pharm.url();
  await pharm.getByLabel('Title').fill('E2E Scheduled post');
  await pharm.locator('.post-body').click();
  await pharm.keyboard.type('Coming tomorrow.');
  await pharm.fill('#publishAt', '2020-01-01T09:00');
  await pharm.getByRole('button', { name: 'Schedule' }).click();
  check('a time in the past is refused', await toast(pharm, /Pick a time in the future/));
  await pharm.fill('#publishAt', nepalTomorrow());
  await pharm.getByRole('button', { name: 'Schedule' }).click();
  check('schedule for tomorrow', await toast(pharm, /Published/));
  await pharm.goto(B + '/blog?view=scheduled');
  check('it shows as Scheduled', await pharm.getByRole('link', { name: 'E2E Scheduled post' }).isVisible());
  data = await feed();
  check('feed leaves out the scheduled post', !data.posts.some((p) => p.title === 'E2E Scheduled post'));

  // Trash, restore, trash again; the owner deletes for good.
  await pharm.goto(schedUrl);
  await pharm.getByRole('button', { name: 'Move to trash' }).click();
  await confirm(pharm, 'Move to trash');
  check('moved to trash', await toast(pharm, /Moved to the trash/));
  await pharm.getByRole('button', { name: 'Restore' }).click();
  check('restored as a draft', await toast(pharm, /Restored/));

  await owner.goto(postUrl);
  await owner.getByRole('button', { name: 'Move to trash' }).click();
  await confirm(owner, 'Move to trash');
  await toast(owner, /Moved to the trash/);
  await owner.getByRole('button', { name: 'Delete for good' }).click();
  await confirm(owner, 'Delete for good');
  await owner.waitForURL('**/blog?view=trash', { timeout: 20000 });
  check('owner deletes for good', (await owner.getByRole('link', { name: 'E2E Winter skin care tips' }).count()) === 0);
  const k = process.env.SUPABASE_SECRET_KEY; // ask storage itself, not the CDN
  const gone = await fetch(photoSrc.replace('/object/public/', '/object/authenticated/'), { headers: { apikey: k, Authorization: `Bearer ${k}` } });
  check('delete removes the post’s photos', gone.status >= 400, String(gone.status));

  // Activity log in plain words, never the post text.
  await owner.goto(B + '/activity?area=blog');
  const log = await owner.textContent('main');
  check('activity log tells the post’s story', /Sent blog post "E2E Winter skin care tips" for review/.test(log) && /Published blog post/.test(log) && /Deleted blog post "E2E Winter skin care tips" for good/.test(log), log.slice(0, 400));
  check('activity log never shows the post text', !log.includes('Dry air pulls water'));

  await owner.goto(B + '/blog');
  await owner.screenshot({ path: path.join(SHOTS, 'list-1280.png'), fullPage: true });
  await pharm.setViewportSize({ width: 390, height: 844 });
  await pharm.goto(schedUrl);
  await pharm.screenshot({ path: path.join(SHOTS, 'editor-390.png'), fullPage: true });
  const overflow = await pharm.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  const btn = await pharm.getByRole('button', { name: 'Schedule' }).boundingBox();
  check('editor fits a phone screen', !overflow && btn && btn.x + btn.width <= 390, JSON.stringify(btn));

  check('no browser errors', errors.length === 0, errors.join(' | '));
  await browser.close();
});
