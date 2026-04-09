"use client";

import { useState }       from "react";
import { useWallet }      from "@solana/wallet-adapter-react";
import { useVaultState }  from "@/hooks/useVaultState";
import { useDeposit }     from "@/hooks/useDeposit";
import { useWithdraw }    from "@/hooks/useWithdraw";
import { formatUSD, formatShares } from "@/lib/format";
import { motion }         from "framer-motion";

type Tab = "deposit" | "withdraw";

export function VaultCard() {
  const { publicKey }               = useWallet();
  const { data: vault, isLoading }  = useVaultState();
  const { mutate: deposit, isPending: depositing } = useDeposit();
  const { mutate: withdraw, isPending: withdrawing } = useWithdraw();

  const [tab, setTab]     = useState<Tab>("deposit");
  const [amount, setAmount] = useState("");

  const handleSubmit = () => {
    const parsed = parseFloat(amount);
    if (!parsed || parsed <= 0) return;
    const lamports = BigInt(Math.floor(parsed * 1_000_000)); // 6 decimals

    if (tab === "deposit") {
      deposit({ amount: lamports });
    } else {
      withdraw({ shares: lamports });
    }
    setAmount("");
  };

  return (
    <div className="glass-card glow-gold rounded-2xl p-6">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-widest text-gray-500">Strategy Vault</p>
          <h2 className="mt-1 text-2xl font-bold text-white">Lumina Alpha V1</h2>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-green-500/10 px-3 py-1 text-xs font-medium text-green-400">
          <span className="h-1.5 w-1.5 rounded-full bg-green-400 animate-pulse" />
          Active
        </span>
      </div>

      {/* Stats */}
      <div className="mt-6 grid grid-cols-3 gap-4">
        {[
          { label: "Total AUM",      value: isLoading ? "—" : formatUSD(vault?.totalAssets ?? 0n) },
          { label: "Your Shares",    value: isLoading ? "—" : formatShares(vault?.userShares ?? 0n) },
          { label: "Net APY",        value: "—" },
        ].map(({ label, value }) => (
          <div key={label} className="rounded-xl bg-gray-800/50 p-3">
            <p className="text-xs text-gray-500">{label}</p>
            <p className="mt-1 text-lg font-semibold text-white">{value}</p>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="mt-6 flex rounded-xl bg-gray-800/50 p-1">
        {(["deposit", "withdraw"] as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`flex-1 rounded-lg py-2 text-sm font-medium capitalize transition ${
              tab === t
                ? "bg-gray-700 text-white shadow"
                : "text-gray-500 hover:text-gray-300"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {/* Input */}
      <div className="mt-4">
        <label className="mb-1.5 block text-xs text-gray-500">
          Amount (USDC)
        </label>
        <div className="flex gap-2">
          <input
            type="number"
            min="0"
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0.00"
            className="flex-1 rounded-xl border border-gray-700 bg-gray-800 px-4 py-3 text-sm text-white placeholder-gray-600 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500/30"
          />
          <button
            onClick={handleSubmit}
            disabled={!amount || depositing || withdrawing || !publicKey}
            className="rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {depositing || withdrawing ? (
              <span className="inline-flex items-center gap-1.5">
                <svg className="h-4 w-4 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                Signing...
              </span>
            ) : tab === "deposit" ? "Deposit" : "Withdraw"}
          </button>
        </div>
        <p className="mt-2 text-xs text-gray-600">
          {tab === "deposit"
            ? "KYC verification required. Transfers are protected by Solana Confidential Transfers."
            : "Withdrawals are processed instantly. LP shares burned proportionally."}
        </p>
      </div>
    </div>
  );
}
