import type { Metadata, Viewport } from "next";
import { Kanit, Noto_Sans_Thai } from "next/font/google";
import { PwaRegistrar } from "@/components/PwaRegistrar";
import "./globals.css";

const kanit = Kanit({
  subsets: ["thai", "latin"],
  weight: ["500", "700", "900"],
  variable: "--font-kanit",
  display: "swap",
});

const notoSansThai = Noto_Sans_Thai({
  subsets: ["thai", "latin"],
  weight: ["500", "700", "900"],
  variable: "--font-noto-thai",
  display: "swap",
});

export const metadata: Metadata = {
  title: "KCUT STUDIO PRO — 5 Scene Templates & Model Vault",
  description:
    "Mobile-first PWA for Vivo X200 Pro: 5 scene templates, IndexedDB Model Vault, offline -35dB silence cutter, and multi-threaded 1080x1920 MP4 rendering",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "KCUT PRO",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: "#09090b",
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="th" className={`${kanit.variable} ${notoSansThai.variable}`}>
      <body className="bg-black text-white font-sans antialiased">
        <PwaRegistrar />
        <div className="max-w-[480px] mx-auto min-h-screen bg-zinc-950 text-white border-x border-zinc-800/80 flex flex-col">
          {children}
        </div>
      </body>
    </html>
  );
}
