/**
 * services/helius-listener/src/agent-trigger.ts
 *
 * Evaluates whether current yield conditions warrant a rebalance.
 * When conditions are met, fires a rebalance signal to the agent loop.
 *
 * In Week 3 this calls the TEE agent directly.
 * In Week 2 it logs the signal and optionally POSTs to the agent endpoint.
 */

import { YieldStore } from "./store";
import { REBALANCE_SPREAD_BPS, MIN_CONFIDENCE } from "./rwa-config";

let lastRebalanceTs = 0;
const COOLDOWN_MS   = 60 * 60 * 1000; // 1 hour — matches on-chain cooldown

export interface RebalanceSignal {
  fromAsset:       string;
  toAsset:         string;
  spreadBps:       number;
  fromYieldBps:    number;
  toYieldBps:      number;
  confidence:      number;
  timestamp:       number;
}

export async function evaluateRebalance(yields: YieldStore): Promise<void> {
  // Enforce cooldown
  const now = Date.now();
  if (now - lastRebalanceTs < COOLDOWN_MS) {
    return;
  }

  // Find best and worst yielding assets above confidence threshold
  let bestAsset:  string | null = null;
  let worstAsset: string | null = null;
  let bestYield  = -Infinity;
  let worstYield = Infinity;

  for (const [asset, data] of Object.entries(yields)) {
    if (data.confidence < MIN_CONFIDENCE) continue;
    if (data.yieldBps > bestYield) {
      bestYield = data.yieldBps;
      bestAsset = asset;
    }
    if (data.yieldBps < worstYield) {
      worstYield = data.yieldBps;
      worstAsset = asset;
    }
  }

  if (!bestAsset || !worstAsset || bestAsset === worstAsset) return;

  const spread = bestYield - worstYield;

  if (spread < REBALANCE_SPREAD_BPS) {
    console.log(
      `[Agent] Spread ${spread}bps below threshold ${REBALANCE_SPREAD_BPS}bps — no rebalance`
    );
    return;
  }

  const signal: RebalanceSignal = {
    fromAsset:    worstAsset,
    toAsset:      bestAsset,
    spreadBps:    spread,
    fromYieldBps: worstYield,
    toYieldBps:   bestYield,
    confidence:   Math.min(
      yields[bestAsset].confidence,
      yields[worstAsset].confidence
    ),
    timestamp: now,
  };

  console.log(`\n🔄 REBALANCE SIGNAL TRIGGERED`);
  console.log(`   From:   ${signal.fromAsset} (${(signal.fromYieldBps / 100).toFixed(2)}% APY)`);
  console.log(`   To:     ${signal.toAsset} (${(signal.toYieldBps / 100).toFixed(2)}% APY)`);
  console.log(`   Spread: ${signal.spreadBps}bps (threshold: ${REBALANCE_SPREAD_BPS}bps)`);
  console.log(`   Confidence: ${signal.confidence}/100\n`);

  // Fire to agent endpoint if configured (Week 3 TEE agent)
  const agentEndpoint = process.env.AGENT_ENDPOINT;
  if (agentEndpoint) {
    try {
      const res = await fetch(`${agentEndpoint}/rebalance`, {
        method:  "POST",
        headers: {
          "Content-Type":  "application/json",
          "Authorization": `Bearer ${process.env.AGENT_AUTH_TOKEN ?? ""}`,
        },
        body: JSON.stringify(signal),
      });

      if (res.ok) {
        console.log(`✅ Rebalance signal sent to agent`);
        lastRebalanceTs = now;
      } else {
        console.error(`❌ Agent rejected signal: ${res.status}`);
      }
    } catch (err) {
      console.error(`❌ Failed to reach agent: ${(err as Error).message}`);
    }
  } else {
    // Week 2: just log, agent not yet deployed
    console.log(`[Week 2] Agent endpoint not configured — signal logged only`);
    console.log(`         Set AGENT_ENDPOINT in .env to activate (Week 3)\n`);
    lastRebalanceTs = now; // Still update timestamp to prevent spam
  }
}
