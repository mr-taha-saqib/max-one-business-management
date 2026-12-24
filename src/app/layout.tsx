import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { BASE_PATH } from '@/lib/config';
import { themeScript } from '@/lib/theme-script';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Holdwise', template: '%s | Holdwise' },
  description: 'Projects, money, people and documents for every company in the group, in one place.',
  robots: { index: false, follow: false },
  applicationName: 'Holdwise',
  icons: { icon: [{ url: `${BASE_PATH}/icons/icon.svg`, type: 'image/svg+xml' }, { url: `${BASE_PATH}/icons/icon-192.png`, sizes: '192x192' }], apple: `${BASE_PATH}/icons/apple-touch-icon.png` },
  appleWebApp: { capable: true, title: 'Holdwise', statusBarStyle: 'black-translucent' },
};

export const viewport: Viewport = {
  width: 'device-width', initialScale: 1, viewportFit: 'cover',
  themeColor: '#0e2a22',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {process.env.NEXT_PUBLIC_CSP_META && <meta httpEquiv="Content-Security-Policy" content={process.env.NEXT_PUBLIC_CSP_META} />}
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
