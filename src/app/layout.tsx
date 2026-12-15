import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "USE PLAYER — Developed by Joseph MR",
  description: "مشغل موسيقى وفيديو وصور ومستندات يعمل بالكامل على جهازك: تخزين محلي، وصول مباشر للملفات، مساعد ذكي محلي، وعمل دون إنترنت.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon.svg", apple: "/icon.svg" },
  applicationName: "USE PLAYER",
  authors: [{ name: "Joseph MR" }],
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#141414", viewportFit: "cover" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ar" dir="rtl" className="dark" suppressHydrationWarning>
      <body className="bg-[#141414] font-sans text-[#f5f5f5] antialiased selection:bg-sky-500/30 selection:text-white">{children}</body>
    </html>
  );
}
