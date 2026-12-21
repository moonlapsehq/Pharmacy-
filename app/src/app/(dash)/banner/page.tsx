import type { Metadata } from 'next';
import { PageHeader } from '@/components/layout/page-header';
import { requireStaff } from '@/features/auth/dal';
import { BannerManager } from '@/features/banner/components/banner-manager';
import { bannerLinkCategories, bannerSlides } from '@/features/banner/queries';
import { PublishCard } from '@/features/publish/components/publish-card';
import { publishStatus } from '@/features/publish/queries';

export const metadata: Metadata = { title: 'Home banner' };

export default async function BannerPage() {
  await requireStaff('banner.edit');
  const [slides, categories, publish] = await Promise.all([bannerSlides(), bannerLinkCategories(), publishStatus()]);
  return (
    <div className="grid gap-6">
      <PageHeader title="Home banner" description="The sliding banner at the top of the website's home page. Each screen shows our design until you give it a photo." />
      <PublishCard {...publish} />
      <BannerManager slides={slides.map(({ updatedAt, ...s }) => ({ ...s, updatedAt: updatedAt.toISOString() }))} categories={categories} />
    </div>
  );
}
