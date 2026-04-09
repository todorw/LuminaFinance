"use client";

import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";

// Placeholder yield data — replaced by Helius feed in Week 2
const mockData = [
  { date: "Apr 1",  buidl: 4.70, ondo: 4.85, wisdomtree: 4.60 },
  { date: "Apr 2",  buidl: 4.72, ondo: 4.90, wisdomtree: 4.62 },
  { date: "Apr 3",  buidl: 4.75, ondo: 4.93, wisdomtree: 4.65 },
  { date: "Apr 4",  buidl: 4.74, ondo: 5.02, wisdomtree: 4.68 },
  { date: "Apr 5",  buidl: 4.78, ondo: 5.08, wisdomtree: 4.71 },
  { date: "Apr 6",  buidl: 4.82, ondo: 5.10, wisdomtree: 4.74 },
];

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
          <span className="font-medium text-white">{p.value.toFixed(2)}%</span>
        </div>
      ))}
    </div>
  );
};

export function YieldChart() {
  return (
    <div className="glass-card rounded-2xl p-6">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-widest text-gray-500">RWA Yield Monitor</p>
          <h3 className="mt-1 text-lg font-bold text-white">Live Yield Comparison</h3>
        </div>
        <span className="rounded-lg bg-gray-800 px-3 py-1.5 text-xs text-gray-400">7d</span>
      </div>

      {/* Legend */}
      <div className="mt-4 flex items-center gap-5 text-xs">
        {[
          { label: "BUIDL",      color: "#f0c050" },
          { label: "ONDO",       color: "#3b82f6" },
          { label: "WisdomTree", color: "#22c55e" },
        ].map(({ label, color }) => (
          <span key={label} className="flex items-center gap-1.5 text-gray-400">
            <span className="h-2 w-2 rounded-full" style={{ background: color }} />
            {label}
          </span>
        ))}
      </div>

      <div className="mt-4 h-52">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={mockData} margin={{ top: 4, right: 4, bottom: 0, left: -16 }}>
            <defs>
              {[
                { id: "gold",  color: "#f0c050" },
                { id: "blue",  color: "#3b82f6" },
                { id: "green", color: "#22c55e" },
              ].map(({ id, color }) => (
                <linearGradient key={id} id={`grad-${id}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%"  stopColor={color} stopOpacity={0.15} />
                  <stop offset="95%" stopColor={color} stopOpacity={0} />
                </linearGradient>
              ))}
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
            <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#6b7280" }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fontSize: 11, fill: "#6b7280" }} axisLine={false} tickLine={false} domain={["auto", "auto"]} tickFormatter={(v) => `${v}%`} />
            <Tooltip content={<CustomTooltip />} />
            <Area type="monotone" dataKey="buidl"      name="BUIDL"      stroke="#f0c050" strokeWidth={2} fill="url(#grad-gold)"  dot={false} />
            <Area type="monotone" dataKey="ondo"       name="ONDO"       stroke="#3b82f6" strokeWidth={2} fill="url(#grad-blue)"  dot={false} />
            <Area type="monotone" dataKey="wisdomtree" name="WisdomTree" stroke="#22c55e" strokeWidth={2} fill="url(#grad-green)" dot={false} />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <p className="mt-3 text-xs text-gray-600">
        Live data from Helius RWA feed · Rebalance triggers when spread &gt; 200 bps
      </p>
    </div>
  );
}
