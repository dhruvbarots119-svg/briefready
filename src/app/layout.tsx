import type { Metadata, Viewport } from "next";
import { Schibsted_Grotesk } from "next/font/google";
import "./globals.css";

const schibsted = Schibsted_Grotesk({ variable: "--font-schibsted", subsets: ["latin", "latin-ext"] });

const description =
  "Paste a vague project request. See what is confirmed, unclear and missing, then get a draft brief and the questions to ask your client.";

export const metadata: Metadata = {
  title: "BriefReady: turn a vague request into a clear brief",
  description,
  openGraph: { title: "BriefReady", description, type: "website" },
};

export const viewport: Viewport = { themeColor: "#17315c" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${schibsted.variable} antialiased`}>
      <body>{children}</body>
    </html>
  );
}
