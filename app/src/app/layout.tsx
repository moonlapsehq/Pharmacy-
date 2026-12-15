import type { Metadata } from 'next';
import { Anek_Latin } from 'next/font/google';
import { connection } from 'next/server';
import { Toaster } from '@/components/ui/sonner';
import './globals.css';

// Gantabya's dashboard face: a variable width axis for the condensed titles and figures.
const sans = Anek_Latin({ variable: '--font-anek', subsets: ['latin'], axes: ['wdth'] });

export const metadata: Metadata = {
  title: { default: 'Jaimini Pharmacy Dashboard', template: '%s | Jaimini Pharmacy Dashboard' },
  robots: { index: false, follow: false },
  icons: { icon: '/logo.webp' },
};

export default async function RootLayout({ children }: LayoutProps<'/'>) {
  await connection(); // render per request so every page gets the CSP nonce from proxy.ts
  return (
    <html lang="en" className={`${sans.variable} h-full antialiased`}>
      <body className="min-h-full bg-background text-foreground">
        {children}
        <Toaster richColors position="top-center" />
      </body>
    </html>
  );
}
