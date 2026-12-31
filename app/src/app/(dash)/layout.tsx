import { DashShell, type NavItem } from '@/components/layout/dash-shell';
import { requireStaff } from '@/features/auth/dal';
import { can, ROLE_LABEL, type Permission } from '@/features/auth/roles';
import { formatDay } from '@/lib/format';

const NAV: (NavItem & { permission: Permission })[] = [
  { href: '/', label: 'Overview', icon: 'overview', permission: 'dashboard.view' },
  { href: '/products', label: 'Products', icon: 'products', group: 'Catalog', permission: 'products.edit' },
  { href: '/categories', label: 'Categories', icon: 'categories', group: 'Catalog', permission: 'categories.manage' },
  { href: '/discounts', label: 'Member discount', icon: 'discounts', group: 'Catalog', permission: 'categories.manage' },
  { href: '/members', label: 'Members', icon: 'members', group: 'Customers', permission: 'members.view' },
  { href: '/lucky-draw', label: 'Lucky Draw', icon: 'luckydraw', group: 'Customers', permission: 'luckydraw.manage' },
  { href: '/coupons', label: 'Coupons', icon: 'coupons', group: 'Customers', permission: 'coupons.manage' },
  { href: '/blog', label: 'Blog', icon: 'blog', group: 'Website', permission: 'blog.write' },
  { href: '/banner', label: 'Home banner', icon: 'banner', group: 'Website', permission: 'banner.edit' },
  { href: '/staff', label: 'Staff', icon: 'staff', group: 'Team', permission: 'staff.manage' },
  { href: '/activity', label: 'Activity log', icon: 'activity', group: 'Team', permission: 'audit.view' },
];

// Shows the nav for this person. Pages still call requireStaff() themselves:
// a layout is not a security check (it doesn't re-run on navigation).
export default async function DashLayout({ children }: { children: React.ReactNode }) {
  const me = await requireStaff();
  const nav: NavItem[] = NAV.filter((n) => can(me.role, n.permission)).map(({ href, label, icon, group }) => ({ href, label, icon, group }));
  return (
    <DashShell nav={nav} name={me.name} role={ROLE_LABEL[me.role]} today={formatDay(new Date())}>
      {children}
    </DashShell>
  );
}
