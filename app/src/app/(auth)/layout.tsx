import Image from 'next/image';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 px-4 py-10">
      <div className="flex items-center gap-3">
        <Image src="/logo.webp" alt="" width={44} height={44} className="rounded-full bg-white" priority />
        <div className="leading-tight">
          <p className="font-semibold">Jaimini Pharmacy</p>
          <p className="text-sm text-slate-500">Dashboard</p>
        </div>
      </div>
      <div className="w-full max-w-md">{children}</div>
    </main>
  );
}
