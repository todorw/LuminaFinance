/**
 * agent/src/index.ts
 *
 * Lumina Agent Loop — Week 2
 *
 * Runs continuously and:
 *   1. Polls the Helius listener for current RWA yields
 *   2. Validates Pyth oracle data
 *   3. Evaluates rebalance conditions
 *   4. Submits rebalance() transactions to the vault program
 *   5. Reports status to the frontend via the listener API
 *
 * In Week 3 this moves into a TEE (Marlin Oyster / Phala).
 * For Week 2 it runs as a Node.js process.
 *
 * Usage:
 *   cd agent
 *   npm install
 *   npm run start
 */

import * as anchor from "@coral-xyz/anchor";
import {
  Connection,
  Keypair,
  PublicKey,
  Transaction,
} from "@solana/web3.js";
import { TOKEN_2022_PROGRAM_ID } from "@solana/spl-token";
import dotenv from "dotenv";
import fs   from "fs";
import path from "path";

dotenv.config({ path: path.join(__dirname, "../../.env") });

// ─── Config ───────────────────────────────────────────────────────────────────
const RPC_URL           = process.env.ANCHOR_PROVIDER_URL ?? "https://api.devnet.solana.com";
const AGENT_KEYPAIR     = process.env.ANCHOR_WALLET       ?? `${process.env.HOME}/.config/solana/id.json`;
const LISTENER_URL      = process.env.LISTENER_URL        ?? "http://localhost:3001";
const VAULT_PROGRAM_ID  = new PublicKey(process.env.VAULT_PROGRAM_ID ?? "");
const VAULT_STATE_ADDR  = process.env.VAULT_STATE_ADDRESS ? new PublicKey(process.env.VAULT_STATE_ADDRESS) : null;
const POLL_INTERVAL_MS  = parseInt(process.env.AGENT_POLL_INTERVAL_MS ?? "30000"); // 30 seconds
const SPREAD_THRESHOLD  = 200; // bps — matches on-chain config

// Pyth feed addresses (devnet)
const PYTH_FEEDS: Record<string, string> = {
  BUIDL: process.env.BUIDL_PYTH_FEED ?? "GVXRSBjFk6e6J3NbVPXohDJetcTjaeeuykUpbQF8UoMU",
  ONDO:  process.env.ONDO_PYTH_FEED  ?? "Gnt27xtC473ZT2Mw5u8wZ68Z3gULkSTb5DuxJy7eJotD",
  WTSYX: process.env.WTSYX_PYTH_FEED ?? "H6ARHf6YXhGYeQfUzQNGk6rDNnLBQKrenN712K4AQJEG",
  JPMF:  process.env.JPMF_PYTH_FEED  ?? "JBu1AL4obBcCMqKBBxhpWCNUt136ijcuMZLFvTP7iWdB",
};

// ─── State ────────────────────────────────────────────────────────────────────
let agentKeypair: Keypair;
let program:      anchor.Program;
let isRunning     = false;
let tickCount     = 0;

// ─── Boot ─────────────────────────────────────────────────────────────────────
async function boot() {
  console.log("\n✦ Lumina Agent Loop starting...\n");

  // Load agent keypair
  const raw     = JSON.parse(fs.readFileSync(AGENT_KEYPAIR, "utf-8"));
  agentKeypair  = Keypair.fromSecretKey(Uint8Array.from(raw));

  console.log(`  Agent pubkey: ${agentKeypair.publicKey.toBase58()}`);
  console.log(`  RPC:          ${RPC_URL}`);
  console.log(`  Listener:     ${LISTENER_URL}`);
  console.log(`  Poll interval: ${POLL_INTERVAL_MS / 1000}s\n`);

  // Set up Anchor provider
  const connection = new Connection(RPC_URL, "confirmed");
  const provider   = new anchor.AnchorProvider(
    connection,
    new anchor.Wallet(agentKeypair),
    { commitment: "confirmed" }
  );
  anchor.setProvider(provider);

  // Load vault IDL
  let idl: anchor.Idl | null = null;
  try {
    idl = JSON.parse(fs.readFileSync(
      path.join(__dirname, "../../target/idl/lumina_vault.json"),
      "utf-8"
    ));
  } catch {
    console.warn("⚠️  IDL not found — run `anchor build` first");
    console.warn("   Agent will poll yield data but won't submit transactions\n");
  }

  if (idl && VAULT_PROGRAM_ID.toBuffer().some(b => b !== 0)) {
    program = new anchor.Program(idl, provider);
  }

  if (!VAULT_STATE_ADDR) {
    console.warn("⚠️  VAULT_STATE_ADDRESS not set — rebalancing disabled");
    console.warn("   Run `ts-node scripts/initialize-vault.ts` first\n");
  }

  // Start the loop
  isRunning = true;
  await tick(); // Run immediately
  setInterval(tick, POLL_INTERVAL_MS);

  console.log(`✦ Agent running. Press Ctrl+C to stop.\n`);
}

// ─── Main tick ────────────────────────────────────────────────────────────────
async function tick() {
  tickCount++;
  const now = new Date().toISOString();
  console.log(`[Tick ${tickCount}] ${now}`);

  try {
    // 1. Fetch current yields from Helius listener
    const yields = await fetchYields();
    if (!yields) {
      console.log("  ⚠️  No yield data available — skipping\n");
      return;
    }

    // 2. Log current yields
    for (const [asset, data] of Object.entries(yields)) {
      const apy   = (data.yieldBps / 100).toFixed(2);
      const live  = data.confidence > 0 ? "LIVE" : "SEED";
      console.log(`  ${asset.padEnd(6)} ${apy}% APY  [conf:${data.confidence}/100] [${live}]`);
    }

    // 3. Find best rebalance opportunity
    const opportunity = findBestOpportunity(yields);
    if (!opportunity) {
      console.log(`  ✓ No rebalance needed (all spreads < ${SPREAD_THRESHOLD}bps)\n`);
      return;
    }

    console.log(`\n  🎯 Rebalance opportunity detected!`);
    console.log(`     From: ${opportunity.from} (${(opportunity.fromYield / 100).toFixed(2)}%)`);
    console.log(`     To:   ${opportunity.to} (${(opportunity.toYield / 100).toFixed(2)}%)`);
    console.log(`     Spread: ${opportunity.spread}bps\n`);

    // 4. Submit rebalance transaction
    if (program && VAULT_STATE_ADDR) {
      await submitRebalance(opportunity);
    } else {
      console.log("  [DRY RUN] Would submit rebalance — vault not configured\n");
    }

  } catch (err) {
    console.error(`  ❌ Tick error: ${(err as Error).message}\n`);
  }
}

// ─── Fetch yields from Helius listener ───────────────────────────────────────
async function fetchYields(): Promise<Record<string, any> | null> {
  try {
    const res = await fetch(`${LISTENER_URL}/yields`);
    if (!res.ok) return null;
    return res.json();
  } catch {
    console.warn(`  Could not reach Helius listener at ${LISTENER_URL}`);
    console.warn(`  Make sure it's running: cd services/helius-listener && npm run dev`);
    return null;
  }
}

// ─── Find best rebalance opportunity ─────────────────────────────────────────
interface Opportunity {
  from:       string;
  to:         string;
  spread:     number;
  fromYield:  number;
  toYield:    number;
  confidence: number;
}

function findBestOpportunity(
  yields: Record<string, any>
): Opportunity | null {
  let best: Opportunity | null = null;

  const assets = Object.keys(yields);

  for (let i = 0; i < assets.length; i++) {
    for (let j = 0; j < assets.length; j++) {
      if (i === j) continue;

      const from     = assets[i];
      const to       = assets[j];
      const fromData = yields[from];
      const toData   = yields[to];

      // Skip low-confidence data
      if (fromData.confidence < 80 || toData.confidence < 80) continue;

      const spread = toData.yieldBps - fromData.yieldBps;

      if (spread >= SPREAD_THRESHOLD) {
        if (!best || spread > best.spread) {
          best = {
            from,
            to,
            spread,
            fromYield:  fromData.yieldBps,
            toYield:    toData.yieldBps,
            confidence: Math.min(fromData.confidence, toData.confidence),
          };
        }
      }
    }
  }

  return best;
}

// ─── Submit rebalance transaction ────────────────────────────────────────────
async function submitRebalance(opp: Opportunity): Promise<void> {
  if (!program || !VAULT_STATE_ADDR) return;

  const fromPythFeed = new PublicKey(PYTH_FEEDS[opp.from] ?? PublicKey.default);
  const toPythFeed   = new PublicKey(PYTH_FEEDS[opp.to]   ?? PublicKey.default);

  const fromMint = new PublicKey(process.env[`${opp.from}_MINT`] ?? PublicKey.default);
  const toMint   = new PublicKey(process.env[`${opp.to}_MINT`]   ?? PublicKey.default);

  try {
    const tx = await (program.methods as any)
      .rebalance({
        fromAsset:       fromMint,
        toAsset:         toMint,
        amount:          new anchor.BN(1_000_000), // 1 token for now — agent calculates optimal in Week 3
        minAmountOut:    new anchor.BN(990_000),   // 1% slippage tolerance
        currentYieldBps: opp.fromYield,
        targetYieldBps:  opp.toYield,
        oracleConfidence: opp.confidence,
      })
      .accounts({
        agentSigner:     agentKeypair.publicKey,
        vaultState:      VAULT_STATE_ADDR,
        fromMint,
        toMint,
        vaultFromAccount: await getVaultTokenAccount(fromMint),
        vaultToAccount:   await getVaultTokenAccount(toMint),
        fromPythFeed,
        toPythFeed,
        tokenProgram:    TOKEN_2022_PROGRAM_ID,
      })
      .signers([agentKeypair])
      .rpc();

    console.log(`  ✅ Rebalance submitted: ${tx}`);
    console.log(`     Explorer: https://explorer.solana.com/tx/${tx}?cluster=devnet\n`);

  } catch (err: any) {
    console.error(`  ❌ Rebalance failed: ${err.message}`);
    // Don't crash — log and continue on next tick
  }
}

async function getVaultTokenAccount(mint: PublicKey): Promise<PublicKey> {
  if (!VAULT_STATE_ADDR) throw new Error("VAULT_STATE_ADDRESS not set");

  const { getAssociatedTokenAddressSync } = await import("@solana/spl-token");
  return getAssociatedTokenAddressSync(
    mint,
    VAULT_STATE_ADDR,
    true, // allowOwnerOffCurve — vault PDA is off-curve
    TOKEN_2022_PROGRAM_ID
  );
}

// ─── Graceful shutdown ────────────────────────────────────────────────────────
process.on("SIGINT", () => {
  console.log("\n\nShutting down Lumina agent...");
  isRunning = false;
  process.exit(0);
});

boot().catch((err) => {
  console.error("Fatal boot error:", err);
  process.exit(1);
});
