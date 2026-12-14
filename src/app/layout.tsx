import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

import { NavigationProgress } from "@/components/layout/NavigationProgress";

const poppins = localFont({
  variable: "--font-poppins",
  display: "swap",
  src: [
    { path: "./fonts/Poppins-Medium.ttf", weight: "500" },
    { path: "./fonts/Poppins-SemiBold.ttf", weight: "600" },
    { path: "./fonts/Poppins-Bold.ttf", weight: "700" },
  ],
});

const manrope = localFont({
  variable: "--font-manrope",
  display: "swap",
  src: "./fonts/Manrope-Variable.ttf",
  weight: "400 700",
});

export const metadata: Metadata = {
  title: "Tutorama",
  description: "Managed tutoring for families in HSR Layout, Bengaluru.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${poppins.variable} ${manrope.variable} h-full`}>
      <body className="min-h-full bg-background font-sans antialiased">
        <NavigationProgress>{children}</NavigationProgress>
      </body>
    </html>
  );
}
