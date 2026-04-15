/**
 * services/helius-listener/src/store.ts
 *
 * In-memory yield data store.
 * In production replace with Redis for persistence across restarts.
 */

export interface YieldData {
  yieldBps:     number;        // Annualised yield in basis points
  price:        number;        // USD price of the asset
  tvl:          number;        // Total value locked in USD
  lastUpdateTs: number;        // Unix ms timestamp of last update
  txSignature:  string | null; // On-chain tx that triggered this update
  confidence:   number;        // 0–100. 0 = seeded, <80 = low, ≥80 = actionable
}

export interface YieldStore {
  [asset: string]: YieldData;
}

class RWAStore {
  private data: YieldStore = {};

  update(asset: string, update: YieldData): void {
    this.data[asset] = { ...update };
  }

  get(asset: string): YieldData | null {
    return this.data[asset] ?? null;
  }

  getAll(): YieldStore {
    return { ...this.data };
  }

  // Returns the asset with the highest yield above the confidence threshold
  getBestYield(minConfidence = 80): { asset: string; data: YieldData } | null {
    let best: { asset: string; data: YieldData } | null = null;

    for (const [asset, data] of Object.entries(this.data)) {
      if (data.confidence < minConfidence) continue;
      if (!best || data.yieldBps > best.data.yieldBps) {
        best = { asset, data };
      }
    }

    return best;
  }

  // Returns the asset with the lowest yield (candidate for rebalancing out)
  getWorstYield(minConfidence = 80): { asset: string; data: YieldData } | null {
    let worst: { asset: string; data: YieldData } | null = null;

    for (const [asset, data] of Object.entries(this.data)) {
      if (data.confidence < minConfidence) continue;
      if (!worst || data.yieldBps < worst.data.yieldBps) {
        worst = { asset, data };
      }
    }

    return worst;
  }

  // Get spread between two assets in basis points
  getSpread(assetA: string, assetB: string): number | null {
    const a = this.data[assetA];
    const b = this.data[assetB];
    if (!a || !b) return null;
    return a.yieldBps - b.yieldBps;
  }

  // Check if any data is stale (older than maxAgeMs)
  isStale(asset: string, maxAgeMs = 60_000): boolean {
    const d = this.data[asset];
    if (!d) return true;
    return Date.now() - d.lastUpdateTs > maxAgeMs;
  }
}

// Singleton store instance
export const rwaStore = new RWAStore();
