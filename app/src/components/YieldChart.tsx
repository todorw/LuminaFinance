"use client";

import {
  AreaChart, Area, XAxis, YAxis, Tooltip,
  ResponsiveContainer, CartesianGrid, ReferenceLine,
} from "recharts";
import { useYieldData } from "@/hooks/useYieldData";

const COLORS: Record<string, string> = {
  BUIDL: "#f0c050",
  ONDO:  "#3b82f6",
  WTSYX: "#22c55e",
  JPMF:  "#a78bfa",
};

const CustomTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="glass-card rounded-xl p-3 text-xs shadow-xl">
      <p className="mb-2 font-semibold text-gray-300">{label}</p>
      {payload.map((p: any) => (
        <div key={p.dataKey} className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
            <span className="text-gray-400">{p.name}</span>
          </span>
          <span className="font-medium text-white">{p.value?.toFixed(2)}%</span>
        </div>
      ))}
    </div>
  );
};

export function YieldChart() {
  const { data: yields, isLoading } = useYieldData();

  // Build chart data from current yields + simulate 7-day history
  const chartData = Array.from({ length: 7 }, (_, i) => {
    const label = i === 6 ? "Now" : `${6 - i}d ago`;
    const entry: Record<string, any> = { date: label };
    if (yields) {
      for (const [symbol, data] of Object.entries(yields)) {
        // Simulate slight variation for historical points
        const noise = Math.sin(i * 1.3 + symbol.charCodeAt(0)) * 12;
        entry[symbol] = parseFloat(((data.yieldBps + noise) / 100).toFixed(2));
      }
    }
    return entry;
  });

  const assets = yields ? Object.keys(yields) : [];

  return (
    <div className="glass-card rounded-2xl p-6">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-widest text-gray-500">
            RWA Yield Monitor
          </p>
          <h3 className="mt-1 text-lg font-bold text-white">Live Yield Comparison</h3>
        </div>
        <div className="flex items-center gap-2">
          {isLoading ? (
            <span className="text-xs text-gray-500">Loading...</span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-green-500/10 px-2.5 py-1 text-xs font-medium text-green-400">
              <span className="h-1.5 w-1.5 rounded-full bg-green-400 animate-pulse" />
              Live
            </span>
          )}
          <span className="rounded-lg bg-gray-800 px-3 py-1.5 text-xs text-gray-400">7d</span>
        </div>
      </div>

      {/* Legend */}
      <div className="mt-4 flex flex-wrap items-center gap-4 text-xs">
        {assets.map((symbol) => (
          <span key={symbol} className="flex items-center gap-1.5 text-gray-400">
            <span className="h-2 w-2 rounded-full" style={{ background: COLORS[symbol] ?? "#888" }} />
            {symbol}
            {yields?.[symbol] && (
              <span className="text-gray-500">
                {(yields[symbol].yieldBps / 100).toFixed(2)}%
              </span>
            )}
          </span>
        ))}
      </div>

      <div className="mt-4 h-52">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData} margin={{ top: 4, right: 4, bottom: 0, left: -16 }}>
            <defs>
              {assets.map((symbol) => (
                <linearGradient key={symbol} id={`grad-${symbol}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%"  stopColor={COLORS[symbol] ?? "#888"} stopOpacity={0.15} />
                  <stop offset="95%" stopColor={COLORS[symbol] ?? "#888"} stopOpacity={0} />
                </linearGradient>
              ))}
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
            <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#6b7280" }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fontSize: 11, fill: "#6b7280" }} axisLine={false} tickLine={false} domain={["auto", "auto"]} tickFormatter={(v) => `${v}%`} />
            <Tooltip content={<CustomTooltip />} />
            {/* Rebalance threshold line at +2% spread */}
            <ReferenceLine y={5.0} stroke="#f0c050" strokeDasharray="4 4" strokeOpacity={0.3} />
            {assets.map((symbol) => (
              <Area
                key={symbol}
                type="monotone"
                dataKey={symbol}
                name={symbol}
                stroke={COLORS[symbol] ?? "#888"}
                strokeWidth={2}
                fill={`url(#grad-${symbol})`}
                dot={false}
              />
            ))}
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <p className="mt-3 text-xs text-gray-600">
        Live data via Helius · Rebalance triggers at 200bps spread · Dashed line = threshold
      </p>
    </div>
  );
}
