import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import "./globals.css";

const geist = Geist({ variable: "--font-geist", subsets: ["latin", "latin-ext"] });

const description =
  "Paste a client’s message. See what they forgot to tell you, then get a draft brief and the questions to send back.";

export const metadata: Metadata = {
  title: "BriefReady: find out what your client forgot to tell you",
  description,
  openGraph: { title: "BriefReady", description, type: "website" },
};

export const viewport: Viewport = { themeColor: "#ffffff" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${geist.variable} antialiased`}>
      <body>{children}</body>
    </html>
  );
}
