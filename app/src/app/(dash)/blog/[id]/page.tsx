import type { Metadata } from 'next';
import Link from 'next/link';
import { Eye } from 'lucide-react';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { requireStaff } from '@/features/auth/dal';
import { PostEditor } from '@/features/blog/components/post-editor';
import { PostStatus } from '@/features/blog/components/post-status';
import { blogProductOptions, postOr404 } from '@/features/blog/queries';
import { categoryOptions } from '@/features/categories/queries';
import { UNTITLED } from '@/features/blog/schema';
import { liveState } from '@/features/blog/workflow';
import { env } from '@/lib/env';

export const metadata: Metadata = { title: 'Edit post' };

export default async function EditPostPage({ params }: PageProps<'/blog/[id]'>) {
  const me = await requireStaff('blog.write');
  const [post, products, categories] = await Promise.all([postOr404((await params).id), blogProductOptions(), categoryOptions()]);
  const iso = (d: Date | null) => d?.toISOString() ?? null;

  return (
    <div className="grid gap-6">
      <PageHeader
        title={post.title === UNTITLED ? 'New post' : post.title}
        back={{ href: '/blog', label: 'Blog' }}
        badges={<PostStatus state={liveState(post)} />}
        description={`By ${post.author ?? 'former staff'}`}
        actions={
          <Button variant="outline" nativeButton={false} render={<Link href={`/blog/${post.id}/preview`} target="_blank" />}>
            <Eye /> Preview
          </Button>
        }
      />
      <PostEditor
        key={post.updatedAt.toISOString()}
        supabaseUrl={env.SUPABASE_URL}
        catalog={{ products, categories: categories.map(({ id, name, subcategories }) => ({ id, name, subcategories })) }}
        me={{ id: me.id, role: me.role, name: me.name }}
        post={{
          id: post.id,
          title: post.title,
          excerpt: post.excerpt,
          labels: post.labels,
          coverPath: post.coverPath,
          coverAlt: post.coverAlt,
          productId: post.productId,
          slug: post.slug,
          body: post.body,
          status: post.status,
          publishAt: iso(post.publishAt),
          firstPublishedAt: iso(post.firstPublishedAt),
          updatedAt: post.updatedAt.toISOString(),
          authorId: post.authorId,
          approver: post.approver,
          reviewerName: post.reviewerName,
        }}
      />
    </div>
  );
}
