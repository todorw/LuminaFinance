import * as anchor from "@coral-xyz/anchor";
import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import { TOKEN_2022_PROGRAM_ID, getAssociatedTokenAddressSync } from "@solana/spl-token";
import Fastify from "fastify";
import dotenv from "dotenv";
import fs from "fs";
import path from "path";
import { attestation } from "./attestation";
import { jupiterQuote } from "./jupiter-client";
import { pythValidator } from "./pyth-validator";
import { rebalanceLogger } from "./logger";

dotenv.config({ path: path.join(__dirname, "../../../.env") });

const IS_TEE = process.env.IS_TEE === "true";
const RPC_URL = process.env.ANCHOR_PROVIDER_URL ?? "https://api.devnet.solana.com";
const LISTENER_URL = process.env.LISTENER_URL ?? "http://localhost:3001";
const VAULT_PROGRAM_STR = process.env.VAULT_PROGRAM_ID ?? "";
const VAULT_STATE_STR = process.env.VAULT_STATE_ADDRESS ?? "";
const POLL_MS = parseInt(process.env.AGENT_POLL_INTERVAL_MS ?? "30000");
const SPREAD_THRESHOLD = 200;
const MIN_CONFIDENCE = 80;
const AGENT_PORT = parseInt(process.env.TEE_AGENT_PORT ?? "3002");

const PYTH_FEEDS: Record<string, string> = {
  BUIDL: process.env.BUIDL_PYTH_FEED ?? "GVXRSBjFk6e6J3NbVPXohDJetcTjaeeuykUpbQF8UoMU",
  ONDO: process.env.ONDO_PYTH_FEED ?? "Gnt27xtC473ZT2Mw5u8wZ68Z3gULkSTb5DuxJy7eJotD",
  WTSYX: process.env.WTSYX_PYTH_FEED ?? "H6ARHf6YXhGYeQfUzQNGk6rDNnLBQKrenN712K4AQJEG",
  JPMF: process.env.JPMF_PYTH_FEED ?? "JBu1AL4obBcCMqKBBxhpWCNUt136ijcuMZLFvTP7iWdB",
};
const MINTS: Record<string, string> = {
  BUIDL: process.env.BUIDL_MINT ?? "",
  ONDO: process.env.ONDO_MINT ?? "",
  WTSYX: process.env.WTSYX_MINT ?? "",
  JPMF: process.env.JPMF_MINT ?? "",
};

let agentKeypair: Keypair;
let program: anchor.Program | null = null;
let connection: Connection;
let tickCount = 0;
let lastRebalanceTs = 0;
const COOLDOWN_MS = 60 * 60 * 1000;

const server = Fastify({ logger: false });
server.get("/health", async () => ({
  status: "ok", mode: IS_TEE ? "tee" : "local",
  pubkey: agentKeypair?.publicKey.toBase58() ?? "not-init",
  tick: tickCount, uptime: process.uptime(),
}));
server.get("/attestation", async (_req, reply) => {
  if (!IS_TEE) return reply.send({ mode: "local-dev", pubkey: agentKeypair.publicKey.toBase58(),
    message: "Attestation not available in local dev mode." });
  return reply.send(await attestation.getDocument(agentKeypair.publicKey));
});
server.post("/rebalance", async (req, reply) => {
  const s = req.body as any;
  if (!s?.fromAsset || !s?.toAsset) return reply.status(400).send({ error: "Missing fromAsset or toAsset" });
  const result = await executeRebalance(s.fromAsset, s.toAsset, s.fromYieldBps, s.toYieldBps, s.spreadBps, s.confidence);
  return reply.send(result);
});

async function boot() {
  console.log(`\n✦ Lumina TEE Agent | Mode: ${IS_TEE ? "🔒 TEE" : "💻 Local"}\n`);
  if (IS_TEE) {
    agentKeypair = Keypair.generate();
    console.log(`  TEE keypair: ${agentKeypair.publicKey.toBase58()}`);
  } else {
    const kpPath = process.env.ANCHOR_WALLET ?? `${process.env.HOME}/.config/solana/id.json`;
    agentKeypair = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(kpPath, "utf-8"))));
    console.log(`  Local keypair: ${agentKeypair.publicKey.toBase58()}`);
  }
  connection = new Connection(RPC_URL, "confirmed");
  const provider = new anchor.AnchorProvider(connection, new anchor.Wallet(agentKeypair), { commitment: "confirmed" });
  anchor.setProvider(provider);
  const idlPath = path.join(__dirname, "../../../target/idl/lumina_vault.json");
  if (fs.existsSync(idlPath)) {
    program = new anchor.Program(JSON.parse(fs.readFileSync(idlPath, "utf-8")), provider);
    console.log("  IDL loaded ✓");
  } else { console.warn("  ⚠️  IDL not found — run anchor build"); }
  await server.listen({ port: AGENT_PORT, host: "0.0.0.0" });
  console.log(`  API: http://localhost:${AGENT_PORT}/health\n`);
  await tick();
  setInterval(tick, POLL_MS);
}

async function tick() {
  tickCount++;
  console.log(`[Tick ${tickCount}] ${new Date().toLocaleTimeString()}`);
  try {
    const yields = await fetch(`${LISTENER_URL}/yields`).then(r => r.ok ? r.json() : null).catch(() => null);
    if (!yields) { console.log("  No yield data\n"); return; }
    for (const [a, d] of Object.entries(yields)) {
      console.log(`  ${a.padEnd(6)} ${((d as any).yieldBps / 100).toFixed(2)}%  [conf:${(d as any).confidence}/100]`);
    }
    if (Date.now() - lastRebalanceTs < COOLDOWN_MS) {
      const rem = Math.floor((COOLDOWN_MS - (Date.now() - lastRebalanceTs)) / 60000);
      console.log(`  ⏳ Cooldown: ${rem}min\n`); return;
    }
    let best: any = null;
    for (const [from, fd] of Object.entries(yields)) {
      for (const [to, td] of Object.entries(yields)) {
        if (from === to || (fd as any).confidence < MIN_CONFIDENCE || (td as any).confidence < MIN_CONFIDENCE) continue;
        const spread = (td as any).yieldBps - (fd as any).yieldBps;
        if (spread >= SPREAD_THRESHOLD && (!best || spread > best.spread)) {
          best = { from, to, spread, fromYield: (fd as any).yieldBps, toYield: (td as any).yieldBps,
            confidence: Math.min((fd as any).confidence, (td as any).confidence) };
        }
      }
    }
    if (!best) { console.log(`  ✓ No rebalance needed\n`); return; }
    console.log(`\n  🎯 ${best.from} → ${best.to} (+${best.spread}bps)\n`);
    const result = await executeRebalance(best.from, best.to, best.fromYield, best.toYield, best.spread, best.confidence);
    if (result.success) lastRebalanceTs = Date.now();
  } catch (err) { console.error(`  ❌ ${(err as Error).message}\n`); }
}

async function executeRebalance(fromAsset: string, toAsset: string, fromYieldBps: number, toYieldBps: number, spreadBps: number, confidence: number) {
  if (!program || !VAULT_STATE_STR) { console.log("  [DRY RUN]\n"); return { success: false, error: "Not configured" }; }
  const fromMintStr = MINTS[fromAsset]; const toMintStr = MINTS[toAsset];
  if (!fromMintStr || !toMintStr) { console.warn(`  ⚠️  Mint not set for ${fromAsset}/${toAsset}`); return { success: false, error: "Mint not configured" }; }
  const fromMint = new PublicKey(fromMintStr); const toMint = new PublicKey(toMintStr);
  const vaultState = new PublicKey(VAULT_STATE_STR);
  const pythOk = await pythValidator.validate(connection, new PublicKey(PYTH_FEEDS[fromAsset]), new PublicKey(PYTH_FEEDS[toAsset]));
  if (!pythOk) { console.log("  ⚠️  Pyth validation failed\n"); return { success: false, error: "Pyth validation failed" }; }
  const quote = await jupiterQuote(fromMintStr, toMintStr, 1_000_000);
  if (!quote) { console.log("  ⚠️  Jupiter quote failed\n"); return { success: false, error: "Jupiter quote failed" }; }
  console.log(`  Jupiter: ${quote.outAmount} out (${quote.priceImpactPct.toFixed(3)}% impact)`);
  try {
    const tx = await (program.methods as any).rebalance({
      fromAsset: fromMint, toAsset: toMint, amount: new anchor.BN(1_000_000),
      minAmountOut: new anchor.BN(Math.floor(quote.outAmount * 0.99)),
      currentYieldBps: fromYieldBps, targetYieldBps: toYieldBps, oracleConfidence: confidence,
    }).accounts({
      agentSigner: agentKeypair.publicKey, vaultState,
      fromMint, toMint,
      vaultFromAccount: getAssociatedTokenAddressSync(fromMint, vaultState, true, TOKEN_2022_PROGRAM_ID),
      vaultToAccount: getAssociatedTokenAddressSync(toMint, vaultState, true, TOKEN_2022_PROGRAM_ID),
      fromPythFeed: new PublicKey(PYTH_FEEDS[fromAsset]),
      toPythFeed: new PublicKey(PYTH_FEEDS[toAsset]),
      tokenProgram: TOKEN_2022_PROGRAM_ID,
    }).signers([agentKeypair]).rpc();
    console.log(`  ✅ ${tx}\n`);
    rebalanceLogger.log({ success: true, signature: tx }, { fromAsset, toAsset, spreadBps });
    return { success: true, signature: tx };
  } catch (err: any) {
    console.error(`  ❌ ${err.message}\n`);
    rebalanceLogger.log({ success: false, error: err.message }, { fromAsset, toAsset, spreadBps });
    return { success: false, error: err.message };
  }
}

process.on("SIGINT", () => { console.log("\nShutting down..."); process.exit(0); });
boot().catch(err => { console.error("Fatal:", err); process.exit(1); });
