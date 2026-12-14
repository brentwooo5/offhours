import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AntdRegistry } from "@ant-design/nextjs-registry";
import AntdProvider from "./components/AntdProvider";
import GlobalHeader from "./components/GlobalHeader";
import { I18nProvider } from "@/lib/i18n";
import { SessionBridge } from "@/lib/identity";

export const metadata: Metadata = {
  title: "Offhours · 下班搭子",
  description: "Sign up for after-work club activities, run your club, and see how it's going.",
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@500;700&display=swap" />
      </head>
      <body>
        <AntdRegistry>
          <I18nProvider>
            <AntdProvider>
              <SessionBridge />
              <GlobalHeader />
              <main className="app-main">{children}</main>
            </AntdProvider>
          </I18nProvider>
        </AntdRegistry>
      </body>
    </html>
  );
}
