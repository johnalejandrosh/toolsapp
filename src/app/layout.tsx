import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { prefsScript } from "@/components/os/prefs-script";
import { InlineScript } from "@/components/shell/inline-script";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "toolbox OS",
  description: "Escritorio personal de herramientas: terminal con tmux, atajos, replicación de config y más.",
};

export const viewport: Viewport = {
  themeColor: "#000000",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      data-theme="light"
      data-accent="indigo"
      data-wallpaper="bruma"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="h-full font-sans">
        <InlineScript html={prefsScript} />
        {children}
      </body>
    </html>
  );
}
