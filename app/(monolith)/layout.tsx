import type { Metadata } from "next";
import { Archivo, Big_Shoulders } from "next/font/google";
import s from "./monolith.module.css";

const sans = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--mn-sans", display: "swap" });
const mail = Big_Shoulders({ subsets: ["latin"], axes: ["opsz"], variable: "--mn-mail", display: "swap" });

export const metadata: Metadata = {
  title: "Jaeyoung | AI-native builder",
  description: "Portfolio of Jaeyoung, an AI-native builder who makes web and desktop apps with AI coding agents.",
};

// Runs while the HTML is parsed, before first paint. Sets data-mode on the wrapper ("motion", or "calm" under reduced
// motion): every style that hides content until the intro, or pins the Skills stage, is keyed on it. If the app has not
// started 6 s later the mark is removed again, so the page falls back to its plain, fully visible layout.
const BOOT = `(function(){var r=document.currentScript.parentElement;r.setAttribute("data-mode",matchMedia("(prefers-reduced-motion: reduce)").matches?"calm":"motion");window.__mnBoot=setTimeout(function(){r.removeAttribute("data-mode")},6000)})()`;

export default function MonolithLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={`${s.root} ${sans.variable} ${mail.variable}`} suppressHydrationWarning>
      <script dangerouslySetInnerHTML={{ __html: BOOT }} />
      {children}
    </div>
  );
}
