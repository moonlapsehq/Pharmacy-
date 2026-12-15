import Image from 'next/image';

/**
 * Gantabya's sign-in ticket: the pharmacy on the stub, a dashed tear line with punched
 * notches, then the page's own card (its chrome removed so it reads as one ticket).
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-5 bg-background px-4 py-10">
      <div className="ticket w-full max-w-md rounded-2xl border border-border bg-card [--notch-r:12px] [--notch-y:8.5rem]">
        <div className="flex h-[8.5rem] flex-col items-center justify-center gap-2.5 px-8">
          <span className="flex size-12 items-center justify-center rounded-xl border border-border bg-white p-1">
            <Image src="/logo.webp" alt="" width={40} height={40} className="size-full object-contain" priority />
          </span>
          <div className="text-center">
            <p className="display text-[22px]">Jaimini Pharmacy</p>
            <p className="text-[13px] text-muted-foreground">Staff dashboard</p>
          </div>
        </div>
        <div className="border-t-[1.5px] border-dashed border-border-strong pt-2 pb-4 [&_[data-slot=card]]:rounded-none [&_[data-slot=card]]:border-0 [&_[data-slot=card]]:bg-transparent [&_[data-slot=card]]:px-2">
          {children}
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        Website by{' '}
        <a href="https://www.moonlapse.tech/" target="_blank" rel="noopener" className="font-medium text-ink-2 hover:text-foreground">
          Moonlapse
        </a>
      </p>
    </main>
  );
}
