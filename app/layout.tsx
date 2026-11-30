import type { Metadata, Viewport } from "next";
import { Space_Grotesk, Inter } from "next/font/google";
import "./globals.css";

const display = Space_Grotesk({ subsets: ["latin"], variable: "--font-display", display: "swap" });
const body = Inter({ subsets: ["latin"], variable: "--font-body", display: "swap" });

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: "G Burger by Galaxy | Smashed beef burgers in Wuse 2, Abuja", template: "%s | G Burger by Galaxy" },
  description:
    "Order G Burger by Galaxy online for pickup in Wuse 2, Abuja. Smashed beef patties made fresh in-house, cheese burgers, Big G and chilli cheese fries.",
  openGraph: {
    type: "website",
    siteName: "G Burger by Galaxy",
    title: "G Burger by Galaxy | Order for pickup in Wuse 2, Abuja",
    description: "Smashed beef burgers made fresh. Order online and collect at Wuse 2.",
    locale: "en_NG",
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = { themeColor: "#07070b", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`}>
      <head>
        {/* Marks that JS is running so reveal animations only hide content when they can also show it again. */}
        <script dangerouslySetInnerHTML={{ __html: "document.documentElement.classList.add('js')" }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
