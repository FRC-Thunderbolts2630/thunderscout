import type { Metadata, Viewport } from 'next';
import { inter, rethinkSans } from '@/app/ui/fonts';
import { Analytics } from '@vercel/analytics/react';
import './globals.css';
import Providers from '@/app/providers';

export const metadata: Metadata = {
    title: 'ThunderScout - FRC Scouting',
    description: 'Match and pit scouting, team analytics and match strategy for FRC Team 2630.',
    applicationName: 'ThunderScout',
    manifest: '/manifest.webmanifest',
    appleWebApp: { capable: true, statusBarStyle: 'black-translucent', title: 'ThunderScout' },
    icons: { icon: '/icon.png', apple: '/icons/icon-192.png' },
};

export const viewport: Viewport = {
    width: 'device-width',
    initialScale: 1,
    viewportFit: 'cover',
    themeColor: '#090C12',
    colorScheme: 'dark',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
    return (
        <html lang="en">
            <body className={`${inter.variable} ${rethinkSans.variable} font-sans antialiased dark bg-bg text-fg`}>
                <Analytics />
                <Providers>{children}</Providers>
            </body>
        </html>
    );
}
