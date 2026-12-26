import type { Metadata } from 'next';
import './globals.css';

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
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600&family=JetBrains+Mono:wght@400;500&family=Plus+Jakarta+Sans:wght@500;600;700&display=swap"
        />
      </head>
      <body
        suppressHydrationWarning
        className="font-sans antialiased bg-[#F1F3F4] text-[#202124] selection:bg-[#D2E3FC] selection:text-[#174EA6]"
      >
        {children}
      </body>
    </html>
  );
}
