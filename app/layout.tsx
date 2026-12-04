import type { Metadata } from "next";
import { Inter } from 'next/font/google';
import "./globals.css";
import Providers from './providers';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });

export const metadata: Metadata = {
  title: { default: 'FinanzAssist', template: '%s · FinanzAssist' },
  description: "Belege, Ausgaben, Verträge und Steuerunterlagen an einem Ort – mit KI-Unterstützung.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="de" className={inter.variable}>
      <body className="bg-[#09090b] text-zinc-100">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
