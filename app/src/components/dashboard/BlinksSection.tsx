"use client";
import { motion } from "framer-motion";
const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? "https://lumina.finance";
const STRATEGIES = [
  { name: "Yield Maximiser", slug: "yield-max", apy: "4.82–5.38%", desc: "Rebalances aggressively across BUIDL, ONDO, WTSYX, JPMF when spread ≥ 2%", risk: "Medium" },
  { name: "Conservative",    slug: "conservative", apy: "4.74–4.82%", desc: "Only rebalances when spread exceeds 3%. Prioritises stability over yield.", risk: "Low" },
  { name: "T-Bill Only",     slug: "tbill-only", apy: "4.74–5.10%", desc: "BUIDL, ONDO and WisdomTree only. Zero credit exposure.", risk: "Low" },
];
const RISK_COLORS: Record<string, string> = { Low: "text-green-400 bg-green-500/10", Medium: "text-amber-400 bg-amber-500/10" };
export function BlinksSection() {
  return (
    <section className="mx-auto max-w-6xl px-6 py-16">
      <motion.div initial={{ opacity: 0, y: 12 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} className="mb-10 text-center">
        <span className="mb-4 inline-flex items-center gap-2 rounded-full border border-blue-500/20 bg-blue-500/5 px-4 py-1.5 text-xs font-medium text-blue-400">
          ✦ Solana Actions & Blinks
        </span>
        <h2 className="text-3xl font-bold text-white">One-Click Vault Deployment</h2>
        <p className="mt-3 mx-auto max-w-xl text-gray-400">
          Share a Blink on X and let anyone deploy a Lumina vault directly from their Twitter feed — no DApp required.
        </p>
      </motion.div>
      <div className="grid gap-6 md:grid-cols-3">
        {STRATEGIES.map((s, i) => (
          <motion.div key={s.slug} initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.1 }}
            className="glass-card rounded-2xl p-6 flex flex-col">
            <div className="flex items-start justify-between mb-4">
              <h3 className="text-lg font-bold text-white">{s.name}</h3>
              <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${RISK_COLORS[s.risk]}`}>{s.risk} risk</span>
            </div>
            <div className="mb-4 rounded-xl bg-gray-800/50 px-4 py-3">
              <p className="text-xs text-gray-500">Expected APY range</p>
              <p className="text-2xl font-bold text-white">{s.apy}</p>
            </div>
            <p className="mb-6 text-sm text-gray-400 flex-1">{s.desc}</p>
            <div className="space-y-2">
              <button onClick={() => navigator.clipboard.writeText(`${APP_URL}/api/action?strategy=${s.slug}`)}
                className="w-full rounded-xl border border-gray-700 bg-gray-800/50 px-4 py-2.5 text-sm font-medium text-gray-200 transition hover:border-gray-600 hover:bg-gray-700/50">
                Copy Blink URL
              </button>
              <a href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(`Deploy an autonomous RWA vault with Lumina — ${s.name}\n\n${APP_URL}/api/action?strategy=${s.slug}`)}`}
                target="_blank" rel="noopener noreferrer"
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#1d9bf0]/10 border border-[#1d9bf0]/20 px-4 py-2.5 text-sm font-medium text-[#1d9bf0] transition hover:bg-[#1d9bf0]/20">
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
                </svg>
                Share on X
              </a>
            </div>
          </motion.div>
        ))}
      </div>
      <motion.div initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }} transition={{ delay: 0.3 }}
        className="mt-12 rounded-2xl border border-gray-800 bg-gray-900/50 p-6">
        <h3 className="mb-4 text-sm font-semibold text-gray-300">How Blinks work</h3>
        <div className="grid gap-4 sm:grid-cols-4">
          {[
            { step: "1", title: "Share a link",  desc: "Post a Blink URL on X or Discord" },
            { step: "2", title: "Anyone clicks", desc: "Phantom/Backpack renders the vault UI inline" },
            { step: "3", title: "One signature", desc: "User signs a single transaction to deploy" },
            { step: "4", title: "Vault live",    desc: "Agent starts rebalancing automatically" },
          ].map(({ step, title, desc }) => (
            <div key={step} className="flex items-start gap-3">
              <span className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-blue-500/10 text-xs font-bold text-blue-400">{step}</span>
              <div><p className="text-sm font-medium text-gray-200">{title}</p><p className="text-xs text-gray-500">{desc}</p></div>
            </div>
          ))}
        </div>
      </motion.div>
    </section>
  );
}
