import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import '@fontsource-variable/dm-sans';
import '@fontsource-variable/manrope';
import { themeInit } from '../lib/theme';
import './globals.css';

export const metadata: Metadata = {
  title: 'Stillworth | Personal wealth tracker',
  applicationName: 'Stillworth',
  description: 'Track your cash, investments and retirement balances privately on your device.',
  manifest: '/manifest.webmanifest',
  icons: { icon: '/icon-192.png', apple: '/icon-192.png' },
  appleWebApp: { capable: true, title: 'Stillworth', statusBarStyle: 'default' },
};

export const viewport: Viewport = {
  themeColor: '#f5f7f3',
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-IN" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: themeInit }} /></head>
      <body>{children}</body>
    </html>
  );
}
