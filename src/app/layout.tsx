import type { Metadata } from "next";
import { Manrope, Poppins } from "next/font/google";
import "./globals.css";

import { NavigationProgress } from "@/components/layout/NavigationProgress";

const poppins = Poppins({
  variable: "--font-poppins",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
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
