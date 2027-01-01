'use client';
import { ChevronDown, FolderTree, GalleryHorizontal, LayoutDashboard, LogOut, Menu, Newspaper, Package, ScrollText, UserCheck, UserRound, Users, X, BadgePercent, Gift, TicketPercent } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { signOut } from '@/features/auth/auth-client';
import { cn } from '@/lib/utils';

const ICONS = { overview: LayoutDashboard, products: Package, categories: FolderTree, discounts: BadgePercent, members: UserCheck, luckydraw: Gift, coupons: TicketPercent, blog: Newspaper, banner: GalleryHorizontal, staff: Users, activity: ScrollText };
export type NavItem = { href: string; label: string; icon: keyof typeof ICONS; group?: string };

/** Consecutive items with the same group, in order. */
function grouped(items: NavItem[]) {
  const out: [string | undefined, NavItem[]][] = [];
  for (const item of items) {
    const last = out.at(-1);
    if (last && last[0] === item.group) last[1].push(item);
    else out.push([item.group, [item]]);
  }
  return out;
}

const isActive = (href: string, path: string) => (href === '/' ? path === '/' : path.startsWith(href));

/**
 * Gantabya's shell: the page list sits on the same Mist ground as the page (no dark slab),
 * grouped by job; the open page is a sheet of Paper with the crimson notch on its edge.
 */
export function DashShell({ nav, name, role, today, children }: { nav: NavItem[]; name: string; role: string; today: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  const router = useRouter();

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex h-screen w-64 flex-col border-r border-border bg-background transition-transform duration-300 lg:translate-x-0',
          open ? 'translate-x-0 shadow-overlay' : '-translate-x-full'
        )}
      >
        <div className="flex items-center gap-3 px-4 pt-4 pb-3">
          <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-white p-1">
            <Image src="/logo.webp" alt="" width={32} height={32} className="size-full object-contain" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] leading-tight font-semibold">Jaimini Pharmacy</p>
            <p className="text-[13px] text-muted-foreground">{role}</p>
          </div>
          <button type="button" aria-label="Close menu" onClick={() => setOpen(false)} className="-mr-1 rounded-lg p-2 text-muted-foreground hover:bg-foreground/5 hover:text-foreground lg:hidden">
            <X size={18} />
          </button>
        </div>

        <nav aria-label="Pages" className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
          {grouped(nav).map(([group, items], i) => (
            <div key={group ?? `top-${i}`} className={group ? 'mt-4' : 'mt-1'}>
              {group && <p className="px-3 pb-1 text-[12px] font-medium text-muted-foreground">{group}</p>}
              <ul className="space-y-0.5">
                {items.map((item) => {
                  const Icon = ICONS[item.icon];
                  const active = isActive(item.href, path);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        aria-current={active ? 'page' : undefined}
                        onClick={() => setOpen(false)}
                        className={cn(
                          'relative flex items-center gap-3 rounded-lg px-3 py-2 text-[15px] font-medium transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary',
                          active
                            ? 'bg-card text-foreground ring-1 ring-border before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-r-full before:bg-notch'
                            : 'text-ink-2 hover:bg-foreground/5 hover:text-foreground'
                        )}
                      >
                        <Icon className={cn('size-[18px] shrink-0', active ? 'text-brand-text' : 'text-muted-foreground')} />
                        <span className="truncate">{item.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <p className="border-t border-border px-4 py-3 text-[12px] text-muted-foreground">
          Website by{' '}
          <a href="https://www.moonlapse.tech/" target="_blank" rel="noopener" className="font-medium text-ink-2 hover:text-foreground">
            Moonlapse
          </a>
        </p>
      </aside>

      {open && <button type="button" aria-label="Close menu" onClick={() => setOpen(false)} className="fixed inset-0 z-40 cursor-default bg-black/50 lg:hidden" />}

      <div className="min-w-0 flex-1 lg:pl-64">
        <header className="sticky top-0 z-30 w-full border-b border-border bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/70">
          <div className="mx-auto flex h-14 max-w-[100rem] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-2">
              <button type="button" aria-label="Open menu" onClick={() => setOpen(true)} className="-ml-2 rounded-lg p-2.5 text-ink-2 hover:bg-foreground/5 hover:text-foreground lg:hidden">
                <Menu size={20} />
              </button>
              <p className="truncate text-[15px] font-semibold lg:hidden">Jaimini Pharmacy</p>
              <p className="ticket hidden items-center gap-2 rounded-md border border-border bg-card px-4 py-1 text-[13px] font-medium text-ink-2 [--notch-r:5px] lg:flex">
                <span className="size-1.5 rounded-full bg-notch" aria-hidden="true" />
                <span className="num">{today}</span>
              </p>
            </div>

            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label="Account menu"
                className="flex items-center gap-2 rounded-lg py-1 pr-2 pl-1 text-sm font-medium text-ink-2 hover:bg-foreground/5 hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary"
              >
                <span className="flex size-8 items-center justify-center rounded-full bg-foreground text-[13px] font-semibold text-card">{name.trim().charAt(0).toUpperCase()}</span>
                <span className="hidden max-w-40 truncate sm:block">{name}</span>
                <ChevronDown size={15} className="text-muted-foreground" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuGroup>
                  <DropdownMenuLabel>
                    <span className="block truncate text-sm font-semibold text-foreground">{name}</span>
                    <span className="block text-xs font-normal text-muted-foreground">{role}</span>
                  </DropdownMenuLabel>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => router.push('/account')}>
                  <UserRound /> My account
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={signOut}
                >
                  <LogOut /> Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main className="px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-[100rem]">{children}</div>
        </main>
      </div>
    </div>
  );
}
