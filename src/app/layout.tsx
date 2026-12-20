import type { Metadata, Viewport } from "next";
import { DM_Sans, Lora } from "next/font/google";
import { Toaster } from "sonner";
import { StoreProvider } from "@/components/StoreProvider";
import { LanguageSync } from "@/components/LanguageSync";
import { RegisterServiceWorker } from "@/components/pwa/RegisterServiceWorker";
import { Analytics } from "@/components/Analytics";
import { SITE_URL } from "@/components/landing/site";
import { HOME_TITLE, SITE_DESCRIPTION, SITE_NAME } from "@/lib/seo";
import "./globals.css";

const dmSans = DM_Sans({
  variable: "--font-dm-sans",
  subsets: ["latin"],
});

const lora = Lora({
  variable: "--font-lora",
  subsets: ["latin"],
});

// Ownership tags for Google Search Console and Bing Webmaster Tools, set as environment variables.
const googleVerification = process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION;
const bingVerification = process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION;

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: HOME_TITLE, template: `%s | ${SITE_NAME}` },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  appleWebApp: { capable: true, title: SITE_NAME, statusBarStyle: "default" },
  verification: {
    ...(googleVerification ? { google: googleVerification } : {}),
    ...(bingVerification ? { other: { "msvalidate.01": bingVerification } } : {}),
  },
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
        <Analytics />
      </body>
    </html>
  );
}
