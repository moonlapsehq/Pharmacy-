import { requireStaff } from '@/lib/dal';
import { can, ROLE_LABEL, type Permission } from '@/lib/roles';
import { DashShell, type NavItem } from './shell';

const NAV: (NavItem & { permission: Permission })[] = [
  { href: '/', label: 'Overview', icon: 'overview', permission: 'dashboard.view' },
  { href: '/products', label: 'Products', icon: 'products', group: 'Catalog', permission: 'products.edit' },
  { href: '/categories', label: 'Categories', icon: 'categories', group: 'Catalog', permission: 'categories.manage' },
  { href: '/staff', label: 'Staff', icon: 'staff', group: 'Team', permission: 'staff.manage' },
  { href: '/activity', label: 'Activity log', icon: 'activity', group: 'Team', permission: 'audit.view' },
];

const dayFmt = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kathmandu' });

// Shows the nav for this person. Pages still call requireStaff() themselves:
// a layout is not a security check (it doesn't re-run on navigation).
export default async function DashLayout({ children }: { children: React.ReactNode }) {
  const me = await requireStaff();
  const nav = NAV.filter((n) => can(me.role, n.permission)).map(({ permission: _p, ...item }) => item);
  return (
    <DashShell nav={nav} name={me.name} role={ROLE_LABEL[me.role]} today={dayFmt.format(new Date())}>
      {children}
    </DashShell>
  );
}
