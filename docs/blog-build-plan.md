# Blog Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Staff write blog posts in the dashboard with a Blogger-like editor. The website builds `/blog/`, one page per post and a home-page strip from them.

**Architecture:** Posts are stored in a new `jaimini.blog_posts` table, with the body as Tiptap JSON. The dashboard checks that JSON on every save against an allowlist of formatting, links and media. The website build renders the JSON to HTML itself, with a small dependency-free renderer that only emits known tags, so text from the editor can never become code. Posts reach the website through the existing `/api/catalog` feed and **Publish changes**, like products.

**Tech Stack:** Next.js 16, Drizzle, zod 4, Tiptap 3.35.2 (exact versions), sharp (existing photo pipeline), and the static `build.mjs`.

**Spec:** `docs/blog-plan.md`

**Change from the spec:** the spec stores `body_html` made by the dashboard and cleans it again at build. This plan stores only the JSON and renders it once, at build, with an allowlist renderer. The safety is the same: two layers, the save-time check and the build-time renderer that can only output known tags. It needs one renderer instead of two and no HTML-cleaning library on the website. Dashboard Preview shows the post in a read-only editor with the website's blog styles.

## Global Constraints
- Every page, action and route calls `requireStaff(permission)`, and every write goes through `withActor(me, …)` (see `app/README.md`).
- Actions return `ActionResult`; screens call them through `useAction`.
- New permissions go in `app/src/features/auth/roles.ts`:
  - `'blog.write': ['staff','pharmacist','owner']`
  - `'blog.publish': ['pharmacist','owner']`
  - `'blog.delete': ['owner']`
- Allowed links: `https:`, `mailto:`, `tel:` only.
- Allowed videos: YouTube only, embedded from `https://www.youtube-nocookie.com/embed/<11-char id>`.
- Allowed images in a post: only our own `…/storage/v1/object/public/jaimini-products/blog/…-(600|1200).webp`.
- Search description: up to 160 characters. Title: 1 to 160 characters. Labels: up to 10, each 1 to 40 characters.
- Times are entered and shown in Nepal time (`Asia/Kathmandu`, UTC+5:45).
- No invented posts or sample content. The blog link and home strip are hidden while there are 0 live posts.
- Ask Sandesh before any commit, push, deploy, or creating a GitHub or Vercel job. There are no commit steps below; one approval at the end.
- Dependencies are added with `--save-exact`.

## Review Focus
1. **Two people edit the same post:** autosave must not silently overwrite. A save carries the `updatedAt` it started from; if that doesn't match, the save is refused with "Someone else changed this post. Reload to see their version." Owned by Task 4, tested there.
2. **A title in Nepali letters only** makes an empty web address. The fallback is `post-<first 8 characters of the id>`. Owned by Task 2.
3. **A scheduled time typed in the browser** must be read as Nepal time, not server UTC: `nepalToUtc('2026-12-20T09:00')` gives `2026-12-20T03:15:00.000Z`. Owned by Task 2.
4. **Leaving the editor with unsaved changes** (closing the tab or clicking a nav link) shows the browser's "leave page?" warning. Owned by Task 7, browser test.
5. **A crafted save that skips the editor** (direct action call with a `<script>` node, a `javascript:` link, someone else's image URL or a non-YouTube iframe) is refused at save. Even if bad data reaches the feed, the renderer outputs no tag or attribute outside its list. Owned by Tasks 2 and 9.

---

### Task 1: Table and permissions

**Files:**
- Create: `db/migrations/0007_blog.sql`
- Modify: `app/src/features/auth/roles.ts` (three permissions above)
- Regenerate: `app/src/db/schema.ts` and `relations.ts` via `npm run db:pull` (in `app/`)
- Test: `db/test/isolation.test.mjs` (add a case)

**Interfaces:** Produces `t.blogPostsInJaimini`, with columns:
- `id uuid pk default gen_random_uuid()`
- `slug text unique not null`, check `^[a-z0-9]+(-[a-z0-9]+)*$` and length ≤ 80
- `title text not null`, length 1 to 160
- `excerpt text`, ≤ 160
- `body jsonb not null default '{"type":"doc","content":[]}'`
- `coverPath text`, `coverAlt text` ≤ 200
- `labels text[] not null default '{}'`
- `status text not null default 'draft'`, check in `('draft','review','published','trash')`
- `publishAt timestamptz` (when a published post goes live; a future value means "scheduled")
- `firstPublishedAt timestamptz` (locks the slug once set)
- `authorId text references jaimini.users(id) on delete set null`
- `approvedBy text references jaimini.users(id) on delete set null`
- `reviewerName text` (set by the server only, when the approver is a pharmacist)
- `createdAt`, `updatedAt` (with the `touch` trigger)

Also: `select jaimini.audit('jaimini.blog_posts')`, and `create index on jaimini.blog_posts (status, publish_at)`.

- [ ] **Step 1:** Add a test to `db/test/isolation.test.mjs`. As `jaimini_app`, insert into `jaimini.blog_posts` and expect it to succeed. Insert with `status='live'` and expect a check violation.
- [ ] **Step 2:** Run `cd db && npm test` and expect FAIL: the relation does not exist.
- [ ] **Step 3:** Write the migration, then run `npm run migrate`, which applies it and re-runs the grants.
- [ ] **Step 4:** Run `cd db && npm test` and expect PASS. Then in `app/` run `npm run db:pull && npm run typecheck`; it should be clean.

### Task 2: Post rules (pure, unit-tested)

**Files:**
- Create: `app/src/features/blog/schema.ts`, `app/src/features/blog/schema.test.ts`
- Modify: `app/src/lib/format.ts` (`nepalToUtc`), `app/src/lib/format.test.ts`

**Interfaces (Produces):**
- `PostDoc`: a zod schema for the Tiptap document. Allowed node types:
  - `doc`, `paragraph`, `heading` (level 2 to 4), `bulletList`, `orderedList`, `listItem`, `blockquote`, `horizontalRule`, `hardBreak`, `text`;
  - `image` (attrs `src`, `alt` ≤ 200, `title` = caption ≤ 200);
  - `youtube` (attrs `src`);
  - `table`, `tableRow`, `tableHeader`, `tableCell`.
  - Marks: `bold`, `italic`, `underline`, `strike`, `link` (attrs `href`, `target`).
  - `paragraph` and `heading` may have `textAlign` in `left|center|right|null`.
  - Anything else, or an attribute outside these, is refused.
- `PostInput = z.object({ title, excerpt, labels, coverPath, coverAlt, body: PostDoc, slug })`, with the limits from Global Constraints.
- `postSlug(title: string, id: string): string`: uses `slugify` from `features/products/schema.ts`, sliced to 80; falls back to `post-${id.slice(0,8)}`.
- `isAllowedHref(href: string): boolean`, `youtubeId(src: string): string | null`, `isBlogImageUrl(src: string, supabaseUrl: string): boolean`.
- `readingMinutes(doc): number` = `Math.max(1, Math.round(words / 200))`.
- In `format.ts`: `nepalToUtc(local: string): Date`, which reads a `datetime-local` value as UTC+5:45.

- [ ] **Step 1:** Write tests in `schema.test.ts`:
  - `PostDoc` accepts a doc using every allowed node and mark.
  - It refuses `{type:'codeBlock'}`, `{type:'html'}`, `heading` level 1, a `link` with `href:'javascript:alert(1)'` and with `href:'data:text/html,x'`, an `image` with `src:'https://evil.example/x.webp'`, and a `youtube` with `src:'https://vimeo.com/1'`.
  - `postSlug('मधुमेह', '1234abcd-…') === 'post-1234abcd'`.
  - `postSlug('Winter Skin Care!', id) === 'winter-skin-care'`.
  - `youtubeId('https://youtu.be/dQw4w9WgXcQ') === 'dQw4w9WgXcQ'`.
  - `readingMinutes` of 450 words is 2.

  In `format.test.ts`: `nepalToUtc('2026-12-20T09:00').toISOString() === '2026-12-20T03:15:00.000Z'`.
- [ ] **Step 2:** Run `npm test` in `app/` and expect FAIL: the module is missing.
- [ ] **Step 3:** Implement. `PostDoc` is a recursive `z.lazy` union by `type`. Image `src` is checked with `isBlogImageUrl(src, env.SUPABASE_URL)`. To keep the module pure, `PostInput` is a function `postInput(supabaseUrl)` that returns the schema.
- [ ] **Step 4:** Run `npm test` and expect PASS.

### Task 3: Who may do what (pure, unit-tested)

**Files:**
- Create: `app/src/features/blog/workflow.ts`, `app/src/features/blog/workflow.test.ts`

**Interfaces (Produces):**
- `type PostStatus = 'draft'|'review'|'published'|'trash'`
- `type PostOp = 'edit'|'submit'|'publish'|'unpublish'|'trash'|'restore'|'delete'`
- `allowed(op: PostOp, who: { role: StaffRole; id: string }, post: { status: PostStatus; authorId: string | null }): boolean`
- `nextStatus(op: PostOp): PostStatus | null` (`delete` gives `null`)
- `liveState(post: { status; publishAt: Date | null }, now: Date): 'draft'|'review'|'scheduled'|'live'|'trash'`

Rules:

| Operation | Who | Post state |
|---|---|---|
| `edit` | anyone | draft or review |
| `edit` | pharmacist, owner | also published |
| `submit` | anyone | draft |
| `publish` | pharmacist, owner | draft or review |
| `unpublish` | pharmacist, owner | published |
| `trash` | staff | own draft or review |
| `trash` | pharmacist, owner | any state except trash |
| `restore` | pharmacist, owner | trash, back to draft |
| `delete` | owner | trash only |

- [ ] **Step 1:** Write a test for each row of the rules table, both allowed and refused. Examples: staff can't publish; staff can't edit a published post; staff can't trash someone else's draft; the owner can't delete a draft that isn't in the trash. Also test `liveState` for a published post with a future `publishAt`, which gives `'scheduled'`.
- [ ] **Step 2:** Run `npm test` and expect FAIL.
- [ ] **Step 3:** Implement the rules as a lookup table.
- [ ] **Step 4:** Run `npm test` and expect PASS.

### Task 4: Queries and actions

**Files:**
- Create: `app/src/features/blog/queries.ts`, `app/src/features/blog/actions.ts`

**Interfaces:**
- Consumes: Tasks 1 to 3.
- Produces from `queries.ts`:
  - `listPosts(q: { view: 'all'|'draft'|'review'|'scheduled'|'live'|'trash'; q: string; page: number }): Promise<{ rows, total, pages }>`, 50 per page;
  - `getPost(id)` (React `cache`), returning the post plus its author name;
  - `postOr404(rawId)`;
  - `reviewCount(): Promise<number>`.
- Produces from `actions.ts`:
  - `createPost(): Promise<ActionResult<{ id: string }>>`: an empty draft titled "Untitled post", with slug `post-<id8>`;
  - `savePost(id, input, expectedUpdatedAt: string): Promise<ActionResult<{ updatedAt: string }>>`;
  - `postAction(id, op: Exclude<PostOp,'edit'>, opts?: { publishAt?: string }): Promise<ActionResult>`.

Behaviour:
- `savePost` refuses with the Review Focus 1 message when `updatedAt ≠ expectedUpdatedAt`.
- When `firstPublishedAt` is set, the slug stays as it is and any slug in the input is ignored.
- A duplicate slug is refused with "Another post already uses this web address."
- `publish` sets `status='published'` and `publishAt = opts.publishAt ? nepalToUtc(…) : now()`. It also sets `firstPublishedAt ??= publishAt` and `approvedBy = me.id`, and `reviewerName = me.role==='pharmacist' ? me.name : null`.
- `delete` also removes `blog/<id>/` from storage.
- Every action calls `revalidatePath('/blog','layout')`.

- [ ] **Step 1:** Implement both files, checking with `allowed()` before every write. An action that isn't allowed returns `fail('You can't do that with this post.')`.
- [ ] **Step 2:** Run `npm run typecheck && npm run lint`; both should be clean. These actions are proven by the browser tests in Task 11.

### Task 5: Blog photos

**Files:**
- Create: `app/src/features/blog/photo-actions.ts`
- Modify: `app/src/features/products/photo-actions.ts` (export the shared upload checks)

**Interfaces:**
- Consumes: `makeProductImages`, `signedUploadUrl`, `download`, `upload`, `remove`, and `PRODUCT_IMAGE_*` from products.
- Produces:
  - `startBlogUpload(postId, file: { size; type }): Promise<ActionResult<{ url; key }>>`;
  - `finishBlogUpload(postId, key): Promise<ActionResult<{ src600: string; src1200: string; path: string }>>`.
  - Files go in `jaimini-products/blog/<postId>/<imageId>-(600|1200).webp`.
- The editor inserts `src1200` into the body. A cover stores `path`.
- Images later removed from the body stay in storage until the post is deleted for good. ponytail: unused-image sweep if storage ever matters.

- [ ] **Step 1:** Move the type, size and incoming-download checks out of `startImageUpload`/`finishImageUpload` into one shared helper. Reuse it here with permission `blog.write`, and check `allowed('edit', …)` on the post.
- [ ] **Step 2:** Run `npm run typecheck`; it should be clean. The existing catalog browser suite must still pass 60/60 to prove the product photos still work.

### Task 6: Blog list, navigation, overview count

**Files:**
- Create: `app/src/app/(dash)/blog/page.tsx`, `app/src/features/blog/components/post-table.tsx`, `app/src/features/blog/components/post-status.tsx`
- Modify:
  - `app/src/app/(dash)/layout.tsx`: NAV item `{ href:'/blog', label:'Blog', icon:'blog', group:'Website', permission:'blog.write' }`, with a `blog` icon in `dash-shell.tsx` (lucide `Newspaper`);
  - `app/src/app/(dash)/page.tsx`: a "Waiting for review: N" link for `blog.publish`.

**Interfaces:** Consumes `listPosts` and `reviewCount`, plus the existing `PageHeader`, `Pagination`, `EmptyState` and `TabsNav`-style filter pills (copy the activity page's pattern).

- [ ] **Step 1:** Build the list:
  - filter pills: All, Drafts, Waiting for review, Scheduled, Published, Trash;
  - search by title;
  - columns: title (links to `/blog/<id>`), status badge, author, date, labels;
  - a "New post" button that calls `createPost` and goes to `/blog/<id>`;
  - an empty state with no invented examples.
- [ ] **Step 2:** Run `npm run typecheck && npm run lint`; both should be clean.

### Task 7: Editor, publish box, preview

**Files:**
- Install (in `app/`): `npm i --save-exact @tiptap/react@3.35.2 @tiptap/pm@3.35.2 @tiptap/starter-kit@3.35.2 @tiptap/extension-text-align@3.35.2 @tiptap/extension-image@3.35.2 @tiptap/extension-youtube@3.35.2 @tiptap/extension-table@3.35.2 @tiptap/extensions@3.35.2`
- Create:
  - `app/src/app/(dash)/blog/[id]/page.tsx`
  - `app/src/app/(dash)/blog/[id]/preview/page.tsx`
  - `app/src/features/blog/components/post-editor.tsx` (client)
  - `app/src/features/blog/components/editor-toolbar.tsx`
  - `app/src/features/blog/components/publish-box.tsx`
  - `app/src/features/blog/components/post-settings.tsx` (cover, labels, search description, web address)
- Modify: `app/src/app/globals.css` (`.post-body` styles copied from the website's blog styles in Task 10)

**Interfaces:**
- Consumes: `getPost`, `savePost`, `postAction`, `startBlogUpload`/`finishBlogUpload`, `allowed`, `liveState`, `readingMinutes`.
- The editor extensions must produce exactly the node and mark names `PostDoc` allows:
  - StarterKit with `code`, `codeBlock` and heading level 1 turned off, and `link` limited to `protocols: ['https','mailto','tel']`;
  - TextAlign for `heading` and `paragraph`;
  - Image;
  - Youtube with `nocookie: true`;
  - TableKit;
  - CharacterCount.

Behaviour:
- Toolbar: paragraph or H2 to H4, B, I, U, S, bulleted and numbered lists, quote, align left, centre or right, link add and remove, photo (upload, then ask for alt text and caption), YouTube (paste a URL), table (insert, add or remove a row or column), horizontal line, undo, redo, clear formatting.
- Autosave: 3 s after the last change, only while `status` is `draft` or `review`. A published post saves only through "Update". The status line shows "Saving…", "Saved 10:42" or the error.
- `beforeunload` warns while there are unsaved changes.
- The publish box shows only the buttons `allowed()` permits: Save draft or Update, Send for review, Publish now, Schedule (a `datetime-local` input, Nepal time), Revert to draft, Move to trash, Restore, Delete for good (owner, in trash, with confirm). It also shows the "Reviewed by" line it will produce.
- The settings column holds:
  - cover photo upload with alt text;
  - labels (typed and comma-separated, shown as chips);
  - search description with a live "n / 160" counter;
  - web address (editable until first published, then shown read-only with a lock note).
- Preview at `/blog/<id>/preview` shows the post read-only in `.post-body`, with title, date, reading time and cover.
- A role that can't edit (staff on a published post) sees the editor read-only.

- [ ] **Step 1:** Build the page and components as described.
- [ ] **Step 2:** Run `npm run typecheck && npm run lint && npm run build`; all should be clean.
- [ ] **Step 3:** Take screenshots of the editor at 1280 px and 390 px. Check there's no overflow and the toolbar wraps.

### Task 8: Feed and publish status

**Files:**
- Modify: `app/src/app/api/catalog/route.ts`, `app/src/features/publish/queries.ts`

**Interfaces (Produces):** the feed adds `posts: Array<{ slug, title, excerpt, labels, body, cover: { small, large, alt } | null, author, reviewerName, publishedAt, updatedAt }>`. Only `status='published' and publish_at <= now()` posts are included, newest first. `publishStatus().pending` also counts `blog_posts` changes.

- [ ] **Step 1:** Implement it. In the feed, `body` is the stored JSON as is; the website renders it.
- [ ] **Step 2:** Run `npm run typecheck`; it should be clean.

### Task 9: Website renderer (pure, unit-tested)

**Files:**
- Create: `src/blog-render.js`, `src/blog-render.test.mjs` (website root, run by `node --test src/`)

**Interfaces (Produces):**
- `renderPost(doc): string`
- `postText(doc): string` (for word counts)

Output:
- `p`, `h2` to `h4`, `ul`/`ol`/`li`, `blockquote`, `hr`, `br`;
- `strong`, `em`, `u`, `s`, and `a` with `href` checked again (`https:`, `mailto:`, `tel:`) plus `rel="noopener"` when `target="_blank"`;
- `figure > img[src,alt,loading=lazy] + figcaption`, where `src` must match the blog image URL pattern;
- `div.video > iframe[src=https://www.youtube-nocookie.com/embed/<id>, allowfullscreen, loading=lazy, title]`;
- `table > tbody > tr > th|td`;
- `text-align` only as a class: `al-center` or `al-right`.

All text is escaped. An unknown node renders its children's text only. An unknown mark is ignored.

- [ ] **Step 1:** Write tests:
  - text `<script>alert(1)</script>` comes out escaped;
  - a link `javascript:` gives text with no `<a>`;
  - an image from another host is dropped;
  - a `youtube` node with a non-YouTube src is dropped;
  - an attribute value with `"` is escaped;
  - a full allowed doc gives the expected HTML string;
  - an unknown node `{type:'iframe', attrs:{src:'x'}}` gives no `<iframe`.
- [ ] **Step 2:** Run `node --test src/blog-render.test.mjs` and expect FAIL.
- [ ] **Step 3:** Implement it as a recursive switch on `node.type`.
- [ ] **Step 4:** Run `node --test src/` and expect PASS; the existing order and rx tests still pass.

### Task 10: Website pages

**Files:**
- Modify:
  - `catalog.mjs`: returns `POSTS` (the sample source gives `[]`), with cover and image URLs checked by `httpsUrl`;
  - `build.mjs`: the pages below, menu and footer link, sitemap, `layout()` gains optional `ogImage`, `ogType` and `jsonLd`;
  - `src/styles.css`: `.post-*` and `.post-body` styles from the existing tokens.

**Interfaces:** Consumes `renderPost`, `postText` and `POSTS`.

Pages and changes:
- `blog/index.html` lists cards (cover or the `productMedia({})` cross tile, title, excerpt, date `formatDay`-style in Nepal time, labels). Label chips filter the cards client-side, with `?label=` in the URL.
- `blog/<slug>/index.html` shows:
  - breadcrumbs (Home › Blog › title), title, date, "n min read" and "Reviewed by <reviewerName>, pharmacist" when set;
  - cover and body;
  - the note "General information, not a replacement for advice from your doctor or pharmacist.";
  - a WhatsApp button "Ask our pharmacist about this" (`whatsAppUrl` with the post title);
  - up to 3 related posts sharing a label.
  - Head tags: `og:type=article`, `og:image` = the cover's large version, and JSON-LD `BlogPosting` (headline, datePublished, dateModified, image, author org).
- Home: a "From our blog" section with the latest 3 posts, placed before the FAQ/footer area.
- The menu and footer get "Blog" → `/blog/`.

The blog pages, the home section and the menu and footer link are only made when `POSTS.length > 0`. The sitemap includes `/blog/` and every post.

- [ ] **Step 1:** Build all of the above.
- [ ] **Step 2:** Run `node build.mjs`. With the sample catalog, expect no `blog/` folder and no "Blog" in `dist/index.html`.
- [ ] **Step 3:** Run a build against a local test feed with 2 posts, one having a cover. Expect `dist/blog/index.html` plus 2 post pages, sitemap entries, and the home strip showing 2 cards. Take screenshots at 1280 and 390 px.

### Task 11: Browser tests

**Files:**
- Create: `app/e2e/blog.e2e.mjs`
- Modify: `app/e2e/run.mjs` (add the suite), `app/e2e/db.mjs` (`clean()` deletes posts titled `E2E%` and their storage folder), `app/e2e/website.e2e.mjs` (blog checks)

Checks:
- A staff user creates a post, types a title "E2E Winter skin care" and a body, and autosave shows "Saved".
- Opening the same post in a second tab and saving from the first refuses the second tab's save with the reload message.
- A photo upload inserts an image. The search description counter blocks the 161st character.
- Staff sees no Publish button. Calling `postAction(id,'publish')` directly as staff returns the refusal.
- "Send for review" puts the post in the pharmacist's Overview count of 1.
- The pharmacist publishes; the status is Published and the "Reviewed by" line has the pharmacist's name.
- The web address is now read-only.
- Scheduling another post for tomorrow shows "Scheduled" in the list, and the feed leaves it out.
- The feed (with `CATALOG_TOKEN`) includes the published post and not the draft.
- Moving to trash and restoring works. The owner deletes for good and the list no longer shows it.
- Navigating away with unsaved changes shows the leave-page dialog.
- Website suite: a build from the feed has `/blog/<slug>/` with the title, the reviewed line, a sanitized body and an `og:image`.

- [ ] **Step 1:** Write the suite.
- [ ] **Step 2:** Run `E2E_CONFIRM=yes npm run test:e2e`. All suites should pass, twice in a row, and the database should be back to its starting counts.

### Task 12: Scheduled posts go live on their own (needs Sandesh's OK to switch on)

**Files:**
- Create:
  - `app/src/app/api/publish/scheduled/route.ts`: `POST`, `Bearer CRON_TOKEN` checked with `timingSafeEqual` like the catalog feed. If any published post has `publish_at` after the last `site.publish` and `<= now()`, it calls the deploy hook and logs `site.publish` with `{ reason: 'scheduled' }`. Otherwise it returns `{ published: false }`.
  - `.github/workflows/scheduled-posts.yml` (hourly `curl -fsS -X POST -H "Authorization: Bearer $CRON_TOKEN" $DASHBOARD_URL/api/publish/scheduled`)
- Modify: `app/.env.example` (`CRON_TOKEN`), `app/src/lib/env.ts`

- [ ] **Step 1:** Implement the route. Test it locally with curl:
  - without the token, expect 401;
  - with the token and nothing due, expect `{published:false}`;
  - with a post due and the hook unset, expect 503 "Publishing is not connected yet".
- [ ] **Step 2:** Write the workflow file, but don't add repository secrets or enable it. That happens when the dashboard is hosted, with Sandesh's OK.

## Done when
- `npm test` (dashboard), `node --test src/` (website), `cd db && npm test` and `E2E_CONFIRM=yes npm run test:e2e` all pass.
- `npm run build` is clean and the sample-catalog website build is unchanged.
- Screenshots of the editor, the list, `/blog/` and one post page are checked at 390 and 1280 px.
- Then report to Sandesh and ask before committing.
