import Image from 'next/image';
import Link from 'next/link';
import { SignOutButton } from '@/components/sign-out-button';
import { requireStaff } from '@/lib/dal';
import { can, ROLE_LABEL, type Permission } from '@/lib/roles';
import { NavLinks } from './nav-links';

const NAV: { href: string; label: string; permission: Permission }[] = [
  { href: '/', label: 'Overview', permission: 'dashboard.view' },
  { href: '/products', label: 'Products', permission: 'products.edit' },
  { href: '/categories', label: 'Categories', permission: 'categories.manage' },
  { href: '/staff', label: 'Staff', permission: 'staff.manage' },
  { href: '/activity', label: 'Activity log', permission: 'audit.view' },
  { href: '/account', label: 'My account', permission: 'dashboard.view' },
];

// Shows the nav for this person. Pages still call requireStaff() themselves:
// a layout is not a security check (it doesn't re-run on navigation).
export default async function DashLayout({ children }: { children: React.ReactNode }) {
  const me = await requireStaff();
  const links = NAV.filter((n) => can(me.role, n.permission)).map(({ href, label }) => ({ href, label }));
  return (
    <div className="min-h-screen md:grid md:grid-cols-[240px_1fr]">
      <aside className="border-b bg-white md:sticky md:top-0 md:flex md:h-screen md:flex-col md:border-r md:border-b-0">
        <Link href="/" className="flex items-center gap-3 px-5 py-4">
          <Image src="/logo.webp" alt="" width={36} height={36} className="rounded-full" />
          <span className="leading-tight">
            <span className="block font-semibold">Jaimini Pharmacy</span>
            <span className="block text-xs text-slate-500">Dashboard</span>
          </span>
        </Link>
        <NavLinks links={links} />
        <div className="hidden border-t px-5 py-4 md:mt-auto md:block">
          <p className="truncate text-sm font-medium">{me.name}</p>
          <p className="mb-3 text-xs text-slate-500">{ROLE_LABEL[me.role]}</p>
          <SignOutButton className="w-full" />
        </div>
      </aside>
      <main className="px-4 py-6 md:px-8 md:py-8">{children}</main>
    </div>
  );
}
