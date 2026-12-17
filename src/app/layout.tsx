import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { Toaster } from "sonner";
import "./globals.css";

const inter = Inter({ subsets: ["latin", "latin-ext"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: { default: "QARZDOR — qarzdorlikni nazorat qilish tizimi", template: "%s · QARZDOR" },
  description:
    "Mijozlaringiz qarzini, toʻlovlarini va muddati oʻtgan summalarni bitta qulay tizimda boshqaring.",
  applicationName: "QARZDOR",
};

export const viewport: Viewport = {
  themeColor: "#0f1a33",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="uz" className={inter.variable}>
      <body className="min-h-dvh font-sans">
        {children}
        <Toaster position="top-right" richColors closeButton />
      </body>
    </html>
  );
}
