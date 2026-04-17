/**
 * app/src/hooks/useYieldData.ts
 *
 * Fetches live RWA yield data from the Helius listener service.
 * Falls back to seeded data if the listener is unavailable.
 */

import { useQuery } from "@tanstack/react-query";

export interface AssetYield {
  yieldBps:     number;
  price:        number;
  tvl:          number;
  lastUpdateTs: number;
  txSignature:  string | null;
  confidence:   number;
}

export type YieldMap = Record<string, AssetYield>;

const LISTENER_URL = process.env.NEXT_PUBLIC_LISTENER_URL ?? "http://localhost:3001";

// Seeded fallback data — shown before first live update
const SEED_DATA: YieldMap = {
  BUIDL: { yieldBps: 482, price: 1.00, tvl: 500_000_000, lastUpdateTs: 0, txSignature: null, confidence: 0 },
  ONDO:  { yieldBps: 510, price: 1.00, tvl: 200_000_000, lastUpdateTs: 0, txSignature: null, confidence: 0 },
  WTSYX: { yieldBps: 474, price: 1.00, tvl: 75_000_000,  lastUpdateTs: 0, txSignature: null, confidence: 0 },
  JPMF:  { yieldBps: 538, price: 1.00, tvl: 150_000_000, lastUpdateTs: 0, txSignature: null, confidence: 0 },
};

export function useYieldData() {
  return useQuery<YieldMap>({
    queryKey:        ["yield-data"],
    refetchInterval: 15_000, // 15 seconds
    initialData:     SEED_DATA,
    queryFn: async () => {
      try {
        const res = await fetch(`${LISTENER_URL}/yields`);
        if (!res.ok) return SEED_DATA;
        return res.json();
      } catch {
        return SEED_DATA;
      }
    },
  });
}

export function useSpreadData() {
  return useQuery({
    queryKey:        ["spread-data"],
    refetchInterval: 15_000,
    queryFn: async () => {
      try {
        const res = await fetch(`${LISTENER_URL}/spreads`);
        if (!res.ok) return null;
        return res.json();
      } catch {
        return null;
      }
    },
  });
}
