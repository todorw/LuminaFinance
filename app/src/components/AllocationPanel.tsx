"use client";

import { useYieldData }  from "@/hooks/useYieldData";
import { useSpreadData } from "@/hooks/useYieldData";

const COLORS: Record<string, string> = {
  BUIDL: "#f0c050",
  ONDO:  "#3b82f6",
  WTSYX: "#22c55e",
  JPMF:  "#a78bfa",
};

// Static vault allocation — Week 3 will make this dynamic from on-chain state
const ALLOCATIONS: Record<string, number> = {
  BUIDL: 45,
  ONDO:  35,
  WTSYX: 20,
};

export function AllocationPanel() {
  const { data: yields }  = useYieldData();
  const { data: spreads } = useSpreadData();

  const assets = Object.keys(ALLOCATIONS);
  const rebalanceOps = spreads?.rebalanceOpportunities ?? [];

  return (
    <div className="glass-card rounded-2xl p-6 h-full">
      <p className="text-xs font-medium uppercase tracking-widest text-gray-500">
        Vault Allocation
      </p>
      <h3 className="mt-1 text-lg font-bold text-white">Current Portfolio</h3>

      {/* Stacked bar */}
      <div className="mt-5 flex h-3 overflow-hidden rounded-full">
        {assets.map((symbol) => (
          <div
            key={symbol}
            style={{ width: `${ALLOCATIONS[symbol]}%`, background: COLORS[symbol] }}
            className="transition-all duration-700"
          />
        ))}
      </div>

      {/* Breakdown */}
      <ul className="mt-5 space-y-3">
        {assets.map((symbol) => {
          const yieldBps = yields?.[symbol]?.yieldBps ?? 0;
          const conf     = yields?.[symbol]?.confidence ?? 0;
          return (
            <li key={symbol} className="flex items-center justify-between text-sm">
              <span className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: COLORS[symbol] }} />
                <span className="text-gray-300">{symbol}</span>
                {conf > 0 && (
                  <span className="h-1.5 w-1.5 rounded-full bg-green-400 animate-pulse" title="Live data" />
                )}
              </span>
              <div className="flex items-center gap-3">
                <span className="text-gray-500">
                  {yieldBps > 0 ? `${(yieldBps / 100).toFixed(2)}%` : "—"}
                </span>
                <span className="w-10 text-right font-medium text-white">
                  {ALLOCATIONS[symbol]}%
                </span>
              </div>
            </li>
          );
        })}
      </ul>

      {/* Rebalance opportunities */}
      {rebalanceOps.length > 0 ? (
        <div className="mt-6 rounded-xl border border-green-500/20 bg-green-500/5 p-3">
          <p className="text-xs font-medium text-green-400">🔄 Rebalance Opportunity</p>
          {rebalanceOps.map((op: any) => (
            <p key={op.pair} className="mt-1 text-xs text-gray-300">
              {op.pair.replace("_", " → ")} — spread {op.spreadBps}bps
            </p>
          ))}
        </div>
      ) : (
        <div className="mt-6 rounded-xl border border-amber-500/20 bg-amber-500/5 p-3">
          <p className="text-xs font-medium text-amber-400">Agent Monitoring</p>
          <p className="mt-1 text-xs text-gray-400">
            Watching for 200bps spread threshold across all RWA pairs
          </p>
        </div>
      )}
    </div>
  );
}
