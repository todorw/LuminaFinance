/**
 * services/helius-listener/src/index.ts
 *
 * Helius Webhook Listener — Week 2
 *
 * Receives real-time RWA yield events pushed by Helius and:
 *   1. Parses transaction data for BUIDL, ONDO, WisdomTree
 *   2. Calculates annualised yield from on-chain state changes
 *   3. Stores latest yields in an in-memory store (Redis in production)
 *   4. Exposes a REST API the frontend and agent consume
 *   5. Triggers agent evaluation when yield data updates
 *
 * To run:
 *   cd services/helius-listener
 *   npm install
 *   npm run dev
 *
 * Environment variables: see ../../.env.example
 */

import Fastify from "fastify";
import { rwaStore }         from "./store";
import { parseHeliusEvent } from "./parser";
import { evaluateRebalance } from "./agent-trigger";
import { setupHeliusWebhook } from "./webhook-setup";
import { RWA_CONFIGS }      from "./rwa-config";

const server = Fastify({ logger: true });
const PORT   = parseInt(process.env.LISTENER_PORT ?? "3001");

// ─── Webhook endpoint — Helius POSTs here on every relevant tx ───────────────
server.post("/webhook", async (req, reply) => {
  const events = req.body as any[];

  if (!Array.isArray(events)) {
    return reply.status(400).send({ error: "Expected array of events" });
  }

  for (const event of events) {
    try {
      const parsed = parseHeliusEvent(event);
      if (!parsed) continue;

      // Update in-memory yield store
      rwaStore.update(parsed.asset, {
        yieldBps:       parsed.yieldBps,
        price:          parsed.price,
        tvl:            parsed.tvl,
        lastUpdateTs:   Date.now(),
        txSignature:    parsed.signature,
        confidence:     parsed.confidence,
      });

      server.log.info(
        `[Yield Update] ${parsed.asset}: ${(parsed.yieldBps / 100).toFixed(2)}% APY`
      );

      // Check if this update should trigger a rebalance
      await evaluateRebalance(rwaStore.getAll());

    } catch (err) {
      server.log.error(`Failed to parse event: ${(err as Error).message}`);
    }
  }

  return reply.status(200).send({ ok: true, processed: events.length });
});

// ─── REST API — frontend and agent poll this ─────────────────────────────────

// GET /yields — current yields for all tracked RWA assets
server.get("/yields", async (_req, reply) => {
  return reply.send(rwaStore.getAll());
});

// GET /yields/:asset — single asset yield
server.get<{ Params: { asset: string } }>("/yields/:asset", async (req, reply) => {
  const data = rwaStore.get(req.params.asset);
  if (!data) return reply.status(404).send({ error: "Asset not found" });
  return reply.send(data);
});

// GET /spreads — yield spreads between all asset pairs
server.get("/spreads", async (_req, reply) => {
  const all    = rwaStore.getAll();
  const assets = Object.keys(all);
  const spreads: Record<string, number> = {};

  for (let i = 0; i < assets.length; i++) {
    for (let j = i + 1; j < assets.length; j++) {
      const a = assets[i];
      const b = assets[j];
      const spread = Math.abs(all[a].yieldBps - all[b].yieldBps);
      spreads[`${a}_${b}`] = spread;
    }
  }

  return reply.send({ spreads, threshold: 200, rebalanceOpportunities:
    Object.entries(spreads)
      .filter(([_, s]) => s >= 200)
      .map(([pair, spread]) => ({ pair, spreadBps: spread }))
  });
});

// GET /health — liveness check
server.get("/health", async (_req, reply) => {
  return reply.send({
    status:  "ok",
    assets:  Object.keys(rwaStore.getAll()).length,
    uptime:  process.uptime(),
  });
});

// ─── Boot ────────────────────────────────────────────────────────────────────
async function main() {
  // Seed store with placeholder data so frontend works before first webhook
  for (const [symbol, config] of Object.entries(RWA_CONFIGS)) {
    rwaStore.update(symbol, {
      yieldBps:     config.seedYieldBps,
      price:        config.seedPrice,
      tvl:          config.seedTvl,
      lastUpdateTs: Date.now(),
      txSignature:  null,
      confidence:   0, // 0 = seeded, not live
    });
  }

  // Register webhook with Helius (no-op if HELIUS_API_KEY not set)
  await setupHeliusWebhook().catch((err) =>
    server.log.warn(`Webhook setup skipped: ${err.message}`)
  );

  await server.listen({ port: PORT, host: "0.0.0.0" });
  console.log(`\n✦ Lumina Helius Listener running on http://localhost:${PORT}`);
  console.log(`  POST /webhook  — Helius pushes events here`);
  console.log(`  GET  /yields   — current RWA yields`);
  console.log(`  GET  /spreads  — yield spread analysis\n`);
}

main().catch((err) => {
  console.error("Fatal:", err);
  process.exit(1);
});
