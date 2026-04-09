"use client";

import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { motion }            from "framer-motion";

export function HeroSection() {
  return (
    <section className="relative overflow-hidden grid-bg">
      {/* Ambient glow blobs */}
      <div className="pointer-events-none absolute -top-40 left-1/4 h-96 w-96 rounded-full bg-amber-500/5 blur-3xl" />
      <div className="pointer-events-none absolute -top-20 right-1/4 h-80 w-80 rounded-full bg-blue-500/5 blur-3xl" />

      <div className="mx-auto max-w-6xl px-6 py-24 text-center">
        {/* Badge */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="mb-6 inline-flex items-center gap-2 rounded-full border border-amber-500/20 bg-amber-500/5 px-4 py-1.5 text-xs font-medium text-amber-400"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-amber-400 animate-pulse" />
          Built for Solana Frontier Hackathon 2026
        </motion.div>

        {/* Headline */}
        <motion.h1
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="mb-4 text-5xl font-bold tracking-tight lg:text-7xl"
        >
          Autonomous{" "}
          <span className="gradient-text">RWA Yield</span>
          <br />
          at Institutional Scale
        </motion.h1>

        {/* Subheadline */}
        <motion.p
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.2 }}
          className="mx-auto mb-10 max-w-2xl text-lg text-gray-400"
        >
          Deploy AI agents that monitor BlackRock BUIDL, Ondo, and WisdomTree
          yields 24/7 — rebalancing automatically when spreads exceed 2%, with
          zero front-running via Solana Confidential Transfers.
        </motion.p>

        {/* CTA row */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.3 }}
          className="flex flex-col items-center gap-4 sm:flex-row sm:justify-center"
        >
          <WalletMultiButton />
          <a
            href="#dashboard"
            className="inline-flex items-center gap-2 rounded-xl border border-gray-700 bg-gray-800/50 px-6 py-2.5 text-sm font-medium text-gray-200 transition hover:border-gray-600 hover:bg-gray-700/50"
          >
            View Dashboard
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M17 8l4 4m0 0l-4 4m4-4H3" />
            </svg>
          </a>
        </motion.div>

        {/* Stats strip */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.6, delay: 0.5 }}
          className="mx-auto mt-16 grid max-w-2xl grid-cols-3 divide-x divide-gray-800 rounded-2xl border border-gray-800 bg-gray-900/50"
        >
          {[
            { label: "Protocol AUM",    value: "$0",      sub: "devnet" },
            { label: "Avg. Net APY",    value: "—",       sub: "live soon" },
            { label: "Performance Fee", value: "0.10%",   sub: "on yield only" },
          ].map(({ label, value, sub }) => (
            <div key={label} className="px-6 py-5 text-center">
              <p className="text-2xl font-bold text-white">{value}</p>
              <p className="mt-0.5 text-xs font-medium text-gray-400">{label}</p>
              <p className="text-xs text-gray-600">{sub}</p>
            </div>
          ))}
        </motion.div>
      </div>
    </section>
  );
}
