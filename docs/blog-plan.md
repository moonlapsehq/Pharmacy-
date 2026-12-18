# Blog: plan

Status: draft for Sandesh's approval (2026-12-16). Nothing built yet.

## What and why
Jaimini Pharmacy gets a blog. Staff write posts in the dashboard with the editing options people know from Blogger. The website shows them on a `/blog` page, one page per post, and a "From our blog" strip on the home page. Same look as the rest of the site.

Sandesh left the purpose to us. Our call: the blog is for **trust and search**. Short health articles from a real pharmacist bring people in from Google and give the owner something to share on Facebook and WhatsApp. So every post gets proper search settings and a good share preview. Both come from the same fields.

## Goals
- Staff can write, edit, preview, publish, schedule, unpublish and delete posts without help from Moonlapse.
- Each post is its own fast, static page that Google can read, with a search description, share preview and sitemap entry.
- Health content gets a pharmacist's check before it goes live.

## Non-goals (for now)
- **Reader comments.** The site has no server to store them, and comments on a pharmacy site bring spam and medical questions someone must answer. Each post ends with "Ask our pharmacist on WhatsApp" instead.
- **Raw HTML editing.** Blogger's "HTML view" would let anyone in the dashboard put scripts on the live site. The editor covers what posts need without it.
- **Custom fonts and colours per post.** Posts use the site's own type and colours so they match the other pages.
- **Revision history.** The activity log already records who changed what and when.
- **Nepali/English versions of one post.** A post is written in one language; the writer chooses which.

## Anti-goals (would be a failure even if it works)
- Fake or filler posts. No sample articles are invented; the blog link and home strip stay hidden until the first real post is published.
- A post that promotes prescription medicines to the public, or makes cure claims. The pharmacist check is there for this.
- Anything typed in the editor running as code on the website.

## Constraints from what exists
- The website is static and rebuilt when someone clicks **Publish changes**. Posts reach it the same way products do, through the dashboard feed.
- Dashboard rules: feature module under `src/features/blog/`, `requireStaff()` on every page and action, `withActor()` so the activity log records changes, `ActionResult` + `useAction`, audit trigger on the new table.
- Photos go through the existing pipeline: real-type check, size limits, re-encoded to WebP, EXIF and GPS data stripped.

## Approaches considered
1. **Posts in the dashboard database, a visual editor (Tiptap), static pages at publish time.** *Chosen.* One login, one place for staff, same security and activity log as products. The website stays static and fast. Tiptap is the most widely used open-source editor for React, and it stores posts as structured data, so only the formatting we allow can exist.
2. **Markdown editor.** Less code, but staff would type `## Heading` and `**bold**`. That isn't Blogger-like, and the owner won't use it.
3. **Use a real Blogger blog or a hosted CMS (Sanity, Contentful).** Ready-made, but a second login and another account to pay for or lose. It doesn't follow the dashboard's roles or activity log, and the pages wouldn't share the site's theme without more work.

## Design

### Who can do what (our call)
| | Staff | Pharmacist | Owner |
|---|---|---|---|
| Write and edit drafts | yes | yes | yes |
| Send for review | yes | yes | yes |
| Publish, schedule, unpublish | no | yes | yes |
| Move to trash, restore | own drafts | yes | yes |
| Delete for good (from trash) | no | no | yes |

A staff post shows "Waiting for review" until a pharmacist or the owner publishes it. Publishing records who approved it.

Our calls, raised by the reviewer:
- **Editing a published post:** only a pharmacist or the owner can, and the change goes live with the next **Publish changes**. Staff can't edit published posts; they write a new one or ask. This keeps the review meaningful without a second "changes waiting for review" copy of each post.
- **Web address:** can be changed while the post is a draft and is locked once it's published, so shared links never break. No redirects needed.
- **Trash:** kept until the owner deletes it for good. Nothing is purged automatically.

### Editor: the Blogger options
- **Post:** title, body, cover photo with alt text, labels, a web address made from the title (editable), a search description of up to 160 characters (also the share text), and the publish date.
- **Text:** paragraph, headings H2 to H4, bold, italic, underline, strikethrough, bulleted and numbered lists, quote, left, centre or right alignment, horizontal line, undo and redo, clear formatting.
- **Links:** add, edit and remove, open in a new tab. Only `https:`, `mailto:` and `tel:` links are allowed.
- **Media:** upload photos with alt text and an optional caption, YouTube videos (only YouTube's privacy-mode player), and tables.
- **Working:** autosave every few seconds while drafting, word count and reading time, and **Preview**, which shows the post in the website's look before it goes live.
- **Publishing:** Save draft, Send for review, Publish now, Schedule for a date and time (Nepal time), Revert to draft, Move to trash.
- **Pharmacy extra:** "Reviewed by" line. This is not typed in: it is the name of the pharmacist account that published the post, and the date. A post published by the owner's account shows no "Reviewed by" line unless the owner is also set up as a pharmacist. A health trust signal must not be claimable.

### Data
One new table, `jaimini.blog_posts`:
- id, slug (unique), title, excerpt (search description)
- `body` (the editor's JSON) and `body_html` (safe HTML made from it on save)
- cover photo path and alt text
- labels (a text array)
- status: draft, review, scheduled, published or trash
- publish_at, published_at, author (staff user), approved_by (user; the "Reviewed by" line comes from this user's name and role)
- created_at, updated_at

It gets the audit trigger, like the other tables. Photos go in the existing public `jaimini-products` bucket under a `blog/` folder, through the same image pipeline, and the website links to them the way it already does for product photos. Share previews use the 1200 px version of the cover. No new bucket is needed.

### Safety
- The server turns the editor's JSON into HTML using only the allowed formatting. Anything else is dropped, and link and video addresses are checked.
- The website build cleans the HTML a second time before writing pages, so a bad feed still can't inject a script.
- Every action checks the role on the server, not just in the screen.

### Dashboard screens
- **Blog:** a list with filters for All, Drafts, Waiting for review, Scheduled, Published and Trash, plus search and pages. Each row shows title, status, author, date and labels.
- **New post / edit post:** the editor on the left. On the right, the publish box (status, date, schedule, buttons), then cover photo, labels, search description and web address, and reviewed by.
- **Preview** opens the post in the website's design.
- The Overview gets a "Waiting for review" count for pharmacists and the owner.

### Website
- `/blog/` lists every published post, newest first: cover, title, excerpt, date and labels. Label chips filter the list in the page, like categories in the shop.
- `/blog/<slug>/` shows one post with:
  - title, date and reading time;
  - the "Reviewed by" line;
  - the cover photo and body;
  - a short note: "General information, not a replacement for advice from your doctor or pharmacist";
  - an "Ask our pharmacist on WhatsApp" button;
  - up to three related posts that share a label.
- Each post page carries its search description, share preview (Open Graph) and article data for Google. Posts are added to the sitemap.
- The home page gets "From our blog", the latest three posts, hidden when there are none. "Blog" is added to the menu and footer, also hidden until a post exists.
- Posts come in the same feed as products, all published posts in one response (a pharmacy blog stays small; page the feed if it passes a few hundred posts). The build creates the pages, so the website gets no new code that runs on a server.

### Scheduled posts
A scheduled post only appears after a rebuild. The website builds now publish only posts whose time has passed. An hourly check calls the dashboard: if a scheduled post's time has passed since the last build, it starts a rebuild. Vercel's free plan runs scheduled jobs only once a day, so the hourly check will run from GitHub Actions (free) unless Moonlapse's Vercel plan allows hourly. Until step 4 is set up, Schedule still works: the post goes live at the first **Publish changes** after its time.

## Order of work
1. Table, permissions, the dashboard Blog list, and the editor with drafts, autosave, photos and trash.
2. Review and publish flow, scheduling, preview, and posts added to the feed.
3. Website `/blog`, post pages, home strip, menu link, sitemap and share previews.
4. The hourly scheduled-post check. This needs Sandesh's OK, because it creates a GitHub or Vercel job.

Each step gets tests:
- unit tests for turning a post into HTML and cleaning it, including script and bad-link attempts;
- browser tests for writing, review, publishing, and a staff user being blocked from publishing;
- a website build check that a published post gets its page, its sitemap entry and its home-strip card.

## Left to the builder
- Exact Tiptap extensions and toolbar layout, within the list above.
- How long autosave waits.
- The reading-time formula.
- How post pages look, within the site's existing styles.
