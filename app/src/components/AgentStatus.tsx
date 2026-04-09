"use client";

export function AgentStatus() {
  const activities = [
    { time: "2m ago",  event: "Yield scan",        detail: "BUIDL 4.82% · ONDO 5.10%", status: "info" },
    { time: "1h ago",  event: "Spread check",      detail: "Spread 28bps — below threshold", status: "warn" },
    { time: "3h ago",  event: "Oracle verified",   detail: "Pyth confidence 97/100", status: "ok" },
    { time: "6h ago",  event: "Rebalance skipped", detail: "Cooldown not elapsed", status: "warn" },
    { time: "12h ago", event: "Fees harvested",    detail: "+$0.00 (devnet)", status: "ok" },
  ];

  const statusColor: Record<string, string> = {
    ok:   "bg-green-400",
    warn: "bg-amber-400",
    info: "bg-blue-400",
  };

  return (
    <div className="glass-card rounded-2xl p-6 h-full">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-widest text-gray-500">AI Agent</p>
          <h3 className="mt-1 text-lg font-bold text-white">Lumina Agent #1</h3>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-green-500/10 px-2.5 py-1 text-xs font-medium text-green-400">
          <span className="h-1.5 w-1.5 rounded-full bg-green-400 animate-pulse" />
          TEE Active
        </span>
      </div>

      {/* Agent stats */}
      <div className="mt-4 grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-gray-800/50 p-3">
          <p className="text-xs text-gray-500">Strategy</p>
          <p className="mt-0.5 text-sm font-semibold text-white">Yield Max</p>
        </div>
        <div className="rounded-xl bg-gray-800/50 p-3">
          <p className="text-xs text-gray-500">Rebalances</p>
          <p className="mt-0.5 text-sm font-semibold text-white">0</p>
        </div>
      </div>

      {/* Activity log */}
      <p className="mt-5 mb-3 text-xs font-medium uppercase tracking-widest text-gray-600">
        Activity Log
      </p>
      <ul className="space-y-2.5">
        {activities.map((a, i) => (
          <li key={i} className="flex items-start gap-2.5 text-xs">
            <span className={`mt-1.5 h-1.5 w-1.5 flex-shrink-0 rounded-full ${statusColor[a.status]}`} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-gray-300">{a.event}</span>
                <span className="flex-shrink-0 text-gray-600">{a.time}</span>
              </div>
              <p className="text-gray-500 truncate">{a.detail}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
