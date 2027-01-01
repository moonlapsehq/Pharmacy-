import type { Metadata } from 'next';
import Link from 'next/link';
import { EmptyState } from '@/components/empty-state';
import { PageHeader } from '@/components/layout/page-header';
import { Pagination } from '@/components/pagination';
import { Button } from '@/components/ui/button';
import { requireStaff } from '@/features/auth/dal';
import { NewPostButton } from '@/features/blog/components/new-post-button';
import { LIVE_LABEL } from '@/features/blog/components/post-status';
import { PostTable } from '@/features/blog/components/post-table';
import { listPosts, postCounts } from '@/features/blog/queries';
import { publishStatus } from '@/features/publish/queries';
import { env } from '@/lib/env';
import { POST_VIEWS, PostListQuery, postListHref, type PostView } from '@/features/blog/schema';
import { fieldCls } from '@/lib/ui';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Blog' };
const VIEW_LABEL: Record<PostView, string> = { all: 'All', draft: 'Drafts', review: LIVE_LABEL.review, scheduled: 'Scheduled', live: 'Published', trash: 'Trash' };

export default async function BlogPage({ searchParams }: PageProps<'/blog'>) {
  await requireStaff('blog.write');
  const query = PostListQuery.parse(await searchParams);
  const [{ rows, pages }, counts, { lastAt }] = await Promise.all([listPosts(query), postCounts(), publishStatus()]);
  const site = (env.STOREFRONT_ORIGIN ?? 'https://jaiminipharmacy.com').replace(/\/$/, '');

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Blog"
        description="Health articles for the website. Staff write and send posts for review; a pharmacist or the owner publishes them, then Publish changes puts them on the website."
        actions={<NewPostButton />}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Filter posts" className="flex flex-wrap gap-2">
          {POST_VIEWS.map((v) => (
            <Link
              key={v}
              href={postListHref({ view: v, q: query.q })}
              aria-current={v === query.view ? 'page' : undefined}
              className={cn('rounded-full border px-3 py-1 text-sm font-medium', v === query.view ? 'border-primary bg-brand-surface text-brand-text' : 'border-border bg-card text-ink-2 hover:border-border-strong')}
            >
              {VIEW_LABEL[v]} <span className="num text-muted-foreground">{counts[v]}</span>
            </Link>
          ))}
        </nav>
        <form role="search" className="flex max-w-full gap-2 *:min-w-0">
          {query.view !== 'all' && <input type="hidden" name="view" value={query.view} />}
          <input name="q" defaultValue={query.q} placeholder="Search titles" aria-label="Search posts" className={`${fieldCls} h-9 w-56`} />
          <Button type="submit" variant="outline" size="sm">
            Search
          </Button>
        </form>
      </div>
      {rows.length ? (
        <PostTable rows={rows} site={site} lastPublishAt={lastAt} />
      ) : (
        <EmptyState
          title={query.q ? 'No posts match your search.' : query.view === 'all' ? 'No posts yet.' : `Nothing in ${VIEW_LABEL[query.view]}.`}
          description={query.view === 'all' && !query.q ? 'Write the first one: a short, useful health article your customers will want to read.' : undefined}
          action={query.view === 'all' && !query.q ? <NewPostButton /> : undefined}
        />
      )}
      <Pagination page={query.page} pages={pages} hasNext={query.page < pages} href={(page) => postListHref({ ...query, page })} />
    </div>
  );
}
