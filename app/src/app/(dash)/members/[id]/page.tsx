import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { requireStaff } from '@/features/auth/dal';
import { can } from '@/features/auth/roles';
import { MemberProfileView } from '@/features/members/components/member-profile-view';
import { getMemberProfile } from '@/features/members/queries';

export const metadata: Metadata = { title: 'Member profile' };

export default async function MemberProfilePage({ params }: PageProps<'/members/[id]'>) {
  const me = await requireStaff('members.view');
  const { id } = await params;
  const data = await getMemberProfile(id);
  if (!data) notFound();

  return (
    <MemberProfileView
      data={data}
      canManage={can(me.role, 'members.manage')}
      canOrders={can(me.role, 'members.orders')}
      canReviewRx={can(me.role, 'prescriptions.review')}
    />
  );
}
