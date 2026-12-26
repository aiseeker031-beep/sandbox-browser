import type { Metadata } from 'next';
import { Plus_Jakarta_Sans, DM_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-display',
  display: 'swap',
});

const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-sans',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'ChromeBox — Cross-Version Chrome Sandbox',
  description:
    'Minimal Chrome-based browser testing sandbox with real-time streaming, Chrome version & OS emulation, device presets, and automated screenshot capture.',
  openGraph: {
    title: 'ChromeBox — Cross-Version Chrome Sandbox',
    description:
      'Test websites safely across Chrome versions, operating systems, and devices with live streaming and automated screenshot capture.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'ChromeBox — Cross-Version Chrome Sandbox',
    description:
      'Test websites safely across Chrome versions, operating systems, and devices with live streaming and automated screenshot capture.',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${plusJakarta.variable} ${dmSans.variable} ${jetbrainsMono.variable}`}
    >
      <body
        suppressHydrationWarning
        className="font-sans antialiased bg-[#F1F3F4] text-[#202124] selection:bg-[#D2E3FC] selection:text-[#174EA6]"
      >
        {children}
      </body>
    </html>
  );
}
