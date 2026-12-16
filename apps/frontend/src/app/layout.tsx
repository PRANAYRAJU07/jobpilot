import './globals.css';
import type { Metadata } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import Providers from './providers';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });
const jetbrainsMono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-mono' });

export const metadata: Metadata = {
  title: 'JobPilot AI — Career Automation & Discovery Intelligence',
  description: 'AI-powered job discovery, resume cross-validation, pipeline tracking, and browser automation.',
  manifest: '/manifest.json',
};

export const viewport = {
  themeColor: '#10111B',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" data-theme="dark" className={`${inter.variable} ${jetbrainsMono.variable}`} suppressHydrationWarning>
      <body className={`${inter.className} min-h-screen antialiased swiss-grid-bg`}>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
