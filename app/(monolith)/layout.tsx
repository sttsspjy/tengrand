import type { Metadata } from "next";
import { Archivo, Big_Shoulders } from "next/font/google";
import s from "./monolith.module.css";

const sans = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--mn-sans", display: "swap" });
const mail = Big_Shoulders({ subsets: ["latin"], axes: ["opsz"], variable: "--mn-mail", display: "swap" });

export const metadata: Metadata = {
  title: "Jaeyoung | AI-native builder",
  description: "Portfolio of Jaeyoung, an AI-native builder who makes web and desktop apps with AI coding agents.",
};

export default function MonolithLayout({ children }: { children: React.ReactNode }) {
  return <div className={`${s.root} ${sans.variable} ${mail.variable}`}>{children}</div>;
}
