"use client";

import { useWallet }       from "@solana/wallet-adapter-react";
import { VaultCard }       from "./VaultCard";
import { AgentStatus }     from "./AgentStatus";
import { YieldChart }      from "./YieldChart";
import { AllocationPanel } from "./AllocationPanel";
import { KYCBanner }       from "./KYCBanner";

export function DashboardShell() {
  const { connected } = useWallet();

  if (!connected) {
    return (
      <section id="dashboard" className="mx-auto max-w-6xl px-6 py-20 text-center">
        <div className="glass-card rounded-2xl py-20">
          <p className="text-2xl font-semibold text-gray-300">Connect your wallet to get started</p>
          <p className="mt-2 text-gray-500">Phantom, Solflare, and Backpack supported</p>
        </div>
      </section>
    );
  }

  return (
    <section id="dashboard" className="mx-auto max-w-6xl px-6 py-12">
      <KYCBanner />

      {/* Top row: vault summary + agent status */}
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <VaultCard />
        </div>
        <div>
          <AgentStatus />
        </div>
      </div>

      {/* Middle row: yield chart + allocation */}
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <YieldChart />
        </div>
        <div>
          <AllocationPanel />
        </div>
      </div>
    </section>
  );
}
