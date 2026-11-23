import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: "Ruang Pedagang · Pasar Oro-Oro Dowo",
  description: "Portal pedagang Pasar Oro-Oro Dowo untuk mengelola warung, pesanan, dan pendapatan.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className={inter.variable}>
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
