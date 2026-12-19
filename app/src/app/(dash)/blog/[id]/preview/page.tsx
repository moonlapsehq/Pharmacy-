import type { Metadata } from 'next';
import { requireStaff } from '@/features/auth/dal';
import { PostView } from '@/features/blog/components/post-view';
import { postOr404 } from '@/features/blog/queries';
import { readingMinutes } from '@/features/blog/schema';
import { productImageUrl } from '@/features/products/photos';
import { env } from '@/lib/env';
import { formatDay } from '@/lib/format';

export const metadata: Metadata = { title: 'Preview' };

export default async function PreviewPostPage({ params }: PageProps<'/blog/[id]/preview'>) {
  await requireStaff('blog.write');
  const post = await postOr404((await params).id);
  return (
    <div className="mx-auto grid max-w-3xl gap-6">
      <p className="rounded-lg border border-blue-200 bg-brand-surface px-4 py-2 text-sm text-brand-text">Preview: how the post reads. Close this tab to go back to the editor.</p>
      <article className="grid gap-5 rounded-xl border border-border bg-card p-6 sm:p-10">
        {post.labels.length > 0 && <p className="text-xs font-semibold tracking-wide text-brand-text uppercase">{post.labels.join(' · ')}</p>}
        <h1 className="display text-[32px] leading-tight sm:text-[40px]">{post.title}</h1>
        <p className="num text-sm text-muted-foreground">
          {formatDay(post.publishAt ?? post.updatedAt)} · {readingMinutes(post.body)} min read
          {post.reviewerName && ` · Reviewed by ${post.reviewerName}, pharmacist`}
        </p>
        {post.coverPath && (
          // eslint-disable-next-line @next/next/no-img-element -- storage URL, already resized
          <img src={productImageUrl(env.SUPABASE_URL, post.coverPath, 1200)} alt={post.coverAlt ?? ''} className="aspect-[1.91/1] w-full rounded-lg object-cover" />
        )}
        <PostView body={post.body} supabaseUrl={env.SUPABASE_URL} />
      </article>
    </div>
  );
}
