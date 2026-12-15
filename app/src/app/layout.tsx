import type { Metadata } from 'next';
import { Instrument_Sans } from 'next/font/google';
import { connection } from 'next/server';
import { Toaster } from '@/components/ui/sonner';
import './globals.css';

const sans = Instrument_Sans({ variable: '--font-instrument', subsets: ['latin'] });

export const metadata: Metadata = {
  title: { default: 'Jaimini Pharmacy Dashboard', template: '%s | Jaimini Pharmacy Dashboard' },
  robots: { index: false, follow: false },
  icons: { icon: '/logo.webp' },
};

export default async function RootLayout({ children }: LayoutProps<'/'>) {
  await connection(); // render per request so every page gets the CSP nonce from proxy.ts
  return (
    <html lang="en" className={`${sans.variable} h-full antialiased`}>
      <body className="min-h-full bg-slate-50 text-slate-900">
        {children}
        <Toaster richColors position="top-center" />
      </body>
    </html>
  );
}
