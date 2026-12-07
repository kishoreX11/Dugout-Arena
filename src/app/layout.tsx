import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { Providers } from "@/components/providers";
import { Toaster } from "@/components/ui/sonner";

// Self-hosted variable/static woff2 files (src/fonts/) — same families the
// design was built on, but with zero build-time network dependency.
const barlow = localFont({
  variable: "--font-barlow",
  display: "swap",
  src: [
    { path: "../fonts/barlow-500.woff2", weight: "500" },
    { path: "../fonts/barlow-600.woff2", weight: "600" },
    { path: "../fonts/barlow-700.woff2", weight: "700" },
  ],
});

const spaceGrotesk = localFont({
  variable: "--font-space-grotesk",
  display: "swap",
  src: "../fonts/space-grotesk-var.woff2",
  weight: "300 700",
});

const inter = localFont({
  variable: "--font-inter",
  display: "swap",
  src: "../fonts/inter-var.woff2",
  weight: "100 900",
});

export const metadata: Metadata = {
  title: {
    default: "Dugout Arena — The Cricket Auction Arena",
    template: "%s · Dugout Arena",
  },
  description:
    "Create private or public cricket auctions, draft your franchise squad in real time, and outbid your friends. Mega and Mini auction formats with live bidding, purses and squads.",
  keywords: ["cricket auction", "mega auction", "mini auction", "fantasy cricket", "live bidding", "draft game"],
  applicationName: "Dugout Arena",
  icons: { icon: "/logo.svg" },
  openGraph: {
    title: "Dugout Arena — The Cricket Auction Arena",
    description: "Live multiplayer cricket auctions. Build your squad under the hammer.",
    siteName: "Dugout Arena",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#0C100D",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning data-scroll-behavior="smooth">
      <body
        className={`${barlow.variable} ${spaceGrotesk.variable} ${inter.variable} font-sans antialiased bg-background text-foreground min-h-screen flex flex-col`}
      >
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:top-3 focus:left-3 focus:bg-primary focus:text-primary-foreground focus:px-4 focus:py-2 focus:rounded-lg focus:text-sm focus:font-medium"
        >
          Skip to content
        </a>
        <Providers>
          {children}
          <Toaster position="top-right" />
        </Providers>
      </body>
    </html>
  );
}
