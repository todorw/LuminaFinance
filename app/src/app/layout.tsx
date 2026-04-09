import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { WalletContextProvider } from "@/components/WalletProvider";
import { QueryProvider }         from "@/components/QueryProvider";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = {
  title:       "Lumina — Agentic RWA Yield Optimizer",
  description: "Autonomous AI agents that maximize Real World Asset yields on Solana",
  openGraph: {
    title:       "Lumina Protocol",
    description: "The intelligent yield layer for tokenized real-world assets",
    images:      ["/og-image.png"],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="bg-gray-950 text-gray-100 antialiased">
        <QueryProvider>
          <WalletContextProvider>
            {children}
          </WalletContextProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
