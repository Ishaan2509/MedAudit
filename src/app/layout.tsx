import type { Metadata, Viewport } from "next";
import { DM_Sans, Lora } from "next/font/google";
import { Toaster } from "sonner";
import { StoreProvider } from "@/components/StoreProvider";
import { LanguageSync } from "@/components/LanguageSync";
import { RegisterServiceWorker } from "@/components/pwa/RegisterServiceWorker";
import "./globals.css";

const dmSans = DM_Sans({
  variable: "--font-dm-sans",
  subsets: ["latin"],
});

const lora = Lora({
  variable: "--font-lora",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "MedAudit",
  description: "Medical bill audit and resolution platform",
  applicationName: "MedAudit",
  appleWebApp: { capable: true, title: "MedAudit", statusBarStyle: "default" },
};

export const viewport: Viewport = { themeColor: "#164d40" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full">
      <body className={`${dmSans.variable} ${lora.variable} min-h-full antialiased`}>
        <StoreProvider>{children}</StoreProvider>
        <LanguageSync />
        <RegisterServiceWorker />
        <Toaster richColors position="top-right" />
      </body>
    </html>
  );
}
