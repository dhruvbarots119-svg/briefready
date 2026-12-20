import type { Metadata, Viewport } from "next";
import { Geist_Mono, Instrument_Sans } from "next/font/google";
import "./globals.css";

const sans = Instrument_Sans({ variable: "--font-instrument", subsets: ["latin", "latin-ext"] });
const mono = Geist_Mono({ variable: "--font-cells", subsets: ["latin"], weight: "500" });

const description =
  "Paste a client’s message. Get a ready-to-send reply with the questions to ask before you give a price.";

export const metadata: Metadata = {
  title: "BriefReady: know what to ask your client",
  description,
  openGraph: { title: "BriefReady", description, type: "website" },
};

export const viewport: Viewport = { themeColor: "#ffffff" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable} antialiased`}>
      <body>{children}</body>
    </html>
  );
}
