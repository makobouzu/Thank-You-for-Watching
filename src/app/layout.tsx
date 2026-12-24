import type { Metadata, Viewport } from "next";
import { Inter, Noto_Sans_JP } from "next/font/google";
import { SITE_DESCRIPTION, SITE_TITLE } from "@/lib/i18n";
import "./globals.css";

// Inter for the interface, Noto Sans JP for captions (Japanese and English alike). Self-hosted at build time by next/font.
const ui = Inter({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-ui-src", display: "swap" });
const cap = Noto_Sans_JP({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-cap-src", display: "swap", preload: false });

// the public address of the work (used for absolute OGP and canonical URLs)
const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://thank-you-for-watching-jp.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
  applicationName: SITE_TITLE,
  authors: [{ name: "makobouzu (Makoto Amano)", url: "https://www.mako-bouzu.com" }],
  creator: "makobouzu (Makoto Amano)",
  publisher: "makobouzu (Makoto Amano)",
  keywords: ["speech recognition", "Whisper", "hallucination", "media art", "web art", "makobouzu", "Makoto Amano"],
  category: "art",
  alternates: { canonical: "/" },
  robots: { index: true, follow: true },
  openGraph: {
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    url: "/",
    type: "website",
    siteName: SITE_TITLE,
    locale: "en_US",
    alternateLocale: ["ja_JP"],
  },
  twitter: { card: "summary_large_image", title: SITE_TITLE, description: SITE_DESCRIPTION },
  appleWebApp: { capable: true, title: SITE_TITLE, statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: "#000000",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" translate="no" className={`notranslate ${ui.variable} ${cap.variable}`}>
      {/* the work has its own English / Japanese switch; a browser translator rewrites text behind React and breaks the page */}
      <head>
        <meta name="google" content="notranslate" />
      </head>
      <body>{children}</body>
    </html>
  );
}
