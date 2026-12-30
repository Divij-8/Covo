import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";

import { AuthProvider } from "@/components/auth/auth-provider";

import { OfflineFallback } from "@/components/offline";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Covo — What's the plan?",
    template: "%s · Covo",
  },
  description:
    "Covo helps private groups of friends discover places, share favourites and plan outings together.",
};

export const viewport: Viewport = {
  themeColor: "#101112",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body className={`${jakarta.variable} font-sans antialiased`}>
        <OfflineFallback />
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
