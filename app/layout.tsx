import type { Metadata, Viewport } from "next";
import "@fontsource-variable/hanken-grotesk";
import "./globals.css";

export const metadata: Metadata = {
  title: "Jaeyoung | AI-native builder",
  description: "Portfolio of Jaeyoung, an AI-native builder who ships whole products by directing AI.",
};

export const viewport: Viewport = { themeColor: "#cbbba5" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
