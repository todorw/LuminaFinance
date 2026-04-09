"use client";

const allocations = [
  { name: "BUIDL",      pct: 45, yield: "4.82%", color: "#f0c050" },
  { name: "ONDO",       pct: 35, yield: "5.10%", color: "#3b82f6" },
  { name: "WisdomTree", pct: 20, yield: "4.74%", color: "#22c55e" },
];

export function AllocationPanel() {
  return (
    <div className="glass-card rounded-2xl p-6 h-full">
      <p className="text-xs font-medium uppercase tracking-widest text-gray-500">Vault Allocation</p>
      <h3 className="mt-1 text-lg font-bold text-white">Current Portfolio</h3>

      {/* Stacked bar */}
      <div className="mt-5 flex h-3 overflow-hidden rounded-full">
        {allocations.map((a) => (
          <div
            key={a.name}
            style={{ width: `${a.pct}%`, background: a.color }}
            className="transition-all duration-500"
          />
        ))}
      </div>

      {/* Breakdown */}
      <ul className="mt-5 space-y-3">
        {allocations.map((a) => (
          <li key={a.name} className="flex items-center justify-between text-sm">
            <span className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: a.color }} />
              <span className="text-gray-300">{a.name}</span>
            </span>
            <div className="flex items-center gap-3">
              <span className="text-gray-500">{a.yield}</span>
              <span className="w-10 text-right font-medium text-white">{a.pct}%</span>
            </div>
          </li>
        ))}
      </ul>

      {/* Rebalance target */}
      <div className="mt-6 rounded-xl border border-amber-500/20 bg-amber-500/5 p-3">
        <p className="text-xs font-medium text-amber-400">Agent Target</p>
        <p className="mt-1 text-xs text-gray-400">
          Shift 10% from BUIDL → ONDO when spread clears 200 bps threshold
        </p>
      </div>
    </div>
  );
}
