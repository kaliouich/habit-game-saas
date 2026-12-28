import type { Metadata, Viewport } from "next";
import { Rubik } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getLocale } from "next-intl/server";
import { APP_NAME } from "@/lib/config";
import { Analytics } from "@/components/Analytics";
import { ServiceWorkerRegister } from "@/components/ServiceWorkerRegister";
import { MobileAuthBridgeListener } from "@/components/MobileAuthBridgeListener";
import "./globals.css";

// Rubik partout, comme le planner ; le sous-ensemble arabe évite une police de repli.
const rubik = Rubik({
  variable: "--font-sans",
  subsets: ["latin", "arabic"],
  display: "swap",
});

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
const TAGLINE = "The habit tracker that plays like a game you actually want to win";

export const metadata: Metadata = {
  metadataBase: new URL(APP_URL),
  title: { default: `${APP_NAME} — rebuild your consistency`, template: `%s — ${APP_NAME}` },
  description: `${TAGLINE}. Track habits on a monthly grid, watch your stats update live, and build streaks that stick.`,
  openGraph: {
    type: "website",
    siteName: APP_NAME,
    title: `${APP_NAME} — rebuild your consistency`,
    description: TAGLINE,
  },
  twitter: {
    card: "summary_large_image",
    title: `${APP_NAME} — rebuild your consistency`,
    description: TAGLINE,
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: APP_NAME,
  },
};

export const viewport: Viewport = {
  themeColor: "#ffb6ad",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const locale = await getLocale();

  return (
    <html lang={locale} className={rubik.variable}>
      <body>
        <NextIntlClientProvider>
          {children}
          <Analytics />
          <ServiceWorkerRegister />
          <MobileAuthBridgeListener />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
