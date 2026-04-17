"use client";

import { useEffect, useState } from "react";

interface AgentActivity {
  time:   string;
  event:  string;
  detail: string;
  status: "ok" | "warn" | "info";
}

const LISTENER_URL = process.env.NEXT_PUBLIC_LISTENER_URL ?? "http://localhost:3001";

const STATUS_COLOR: Record<string, string> = {
  ok:   "bg-green-400",
  warn: "bg-amber-400",
  info: "bg-blue-400",
};

export function AgentStatus() {
  const [health, setHealth]       = useState<any>(null);
  const [activities, setActivities] = useState<AgentActivity[]>([
    { time: "—", event: "Agent initializing", detail: "Connecting to Helius listener...", status: "info" },
  ]);

  useEffect(() => {
    const pollHealth = async () => {
      try {
        const res = await fetch(`${LISTENER_URL}/health`);
        if (res.ok) {
          const data = await res.json();
          setHealth(data);
          setActivities((prev) => [
            {
              time:   new Date().toLocaleTimeString(),
              event:  "Health check",
              detail: `${data.assets} assets tracked · uptime ${Math.floor(data.uptime)}s`,
              status: "ok",
            },
            ...prev.slice(0, 4),
          ]);
        }
      } catch {
        setActivities((prev) => [
          {
            time:   new Date().toLocaleTimeString(),
            event:  "Listener offline",
            detail: "Start: cd services/helius-listener && npm run dev",
            status: "warn",
          },
          ...prev.slice(0, 4),
        ]);
      }
    };

    pollHealth();
    const interval = setInterval(pollHealth, 30_000);
    return () => clearInterval(interval);
  }, []);

  const isOnline = health !== null;

  return (
    <div className="glass-card rounded-2xl p-6 h-full">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-widest text-gray-500">AI Agent</p>
          <h3 className="mt-1 text-lg font-bold text-white">Lumina Agent #1</h3>
        </div>
        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
          isOnline
            ? "bg-green-500/10 text-green-400"
            : "bg-gray-500/10 text-gray-400"
        }`}>
          <span className={`h-1.5 w-1.5 rounded-full ${isOnline ? "bg-green-400 animate-pulse" : "bg-gray-500"}`} />
          {isOnline ? "Online" : "Offline"}
        </span>
      </div>

      {/* Stats */}
      <div className="mt-4 grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-gray-800/50 p-3">
          <p className="text-xs text-gray-500">Assets Tracked</p>
          <p className="mt-0.5 text-sm font-semibold text-white">
            {health?.assets ?? "—"}
          </p>
        </div>
        <div className="rounded-xl bg-gray-800/50 p-3">
          <p className="text-xs text-gray-500">Oracle</p>
          <p className="mt-0.5 text-sm font-semibold text-white">Pyth v2</p>
        </div>
        <div className="rounded-xl bg-gray-800/50 p-3">
          <p className="text-xs text-gray-500">Strategy</p>
          <p className="mt-0.5 text-sm font-semibold text-white">Yield Max</p>
        </div>
        <div className="rounded-xl bg-gray-800/50 p-3">
          <p className="text-xs text-gray-500">TEE</p>
          <p className="mt-0.5 text-sm font-semibold text-gray-500">Week 3</p>
        </div>
      </div>

      {/* Activity log */}
      <p className="mt-5 mb-3 text-xs font-medium uppercase tracking-widest text-gray-600">
        Activity Log
      </p>
      <ul className="space-y-2.5">
        {activities.map((a, i) => (
          <li key={i} className="flex items-start gap-2.5 text-xs">
            <span className={`mt-1.5 h-1.5 w-1.5 flex-shrink-0 rounded-full ${STATUS_COLOR[a.status]}`} />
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
