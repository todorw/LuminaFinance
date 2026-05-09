"use client";
import { useYieldData } from "@/hooks/useYieldData";
export function StatsBar() {
  const { data: yields } = useYieldData();
  const bestYield = yields ? Math.max(...Object.values(yields).map((d: any) => d.yieldBps)) : 0;
  const liveCount = yields ? Object.values(yields).filter((d: any) => d.confidence > 0).length : 0;
  const stats = [
    { label: "Total AUM",          value: "$0",                                                    sub: "devnet" },
    { label: "Best Available APY", value: bestYield > 0 ? `${(bestYield/100).toFixed(2)}%` : "—", sub: "live" },
    { label: "Live Feeds",         value: `${liveCount}/4`,                                        sub: "Pyth oracles" },
    { label: "Performance Fee",    value: "0.10%",                                                 sub: "on yield only" },
    { label: "Network",            value: "Solana",                                                sub: "Agave + Firedancer" },
  ];
  return (
    <div className="border-y border-gray-800/50 bg-gray-900/30">
      <div className="mx-auto max-w-6xl px-6">
        <div className="grid grid-cols-2 divide-x divide-gray-800/50 sm:grid-cols-3 lg:grid-cols-5">
          {stats.map(({ label, value, sub }) => (
            <div key={label} className="px-6 py-4 text-center">
              <p className="text-lg font-bold text-white">{value}</p>
              <p className="text-xs font-medium text-gray-500">{label}</p>
              <p className="text-xs text-gray-700">{sub}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
