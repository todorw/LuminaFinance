/**
 * scripts/initialize-vault.ts
 *
 * Initialises a Lumina Strategy Vault on-chain.
 * Must be run AFTER create-rwa-mint.ts and anchor deploy.
 *
 * Usage:
 *   ts-node scripts/initialize-vault.ts
 */

import * as anchor from "@coral-xyz/anchor";
import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import { TOKEN_2022_PROGRAM_ID } from "@solana/spl-token";
import dotenv from "dotenv";
import fs from "fs";

dotenv.config();

// ─── Config ───────────────────────────────────────────────────────────────────
const RPC_URL         = process.env.ANCHOR_PROVIDER_URL  ?? "https://api.devnet.solana.com";
const WALLET_PATH     = process.env.ANCHOR_WALLET        ?? `${process.env.HOME}/.config/solana/id.json`;
const VAULT_PROGRAM   = new PublicKey(process.env.VAULT_PROGRAM_ID   ?? "LMNAVLTxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx");
const RWA_MINT        = new PublicKey(process.env.RWA_MINT_ADDRESS   ?? "");
const AGENT_AUTHORITY = new PublicKey(process.env.AGENT_AUTHORITY    ?? "");
const FEE_RECIPIENT   = new PublicKey(process.env.FEE_RECIPIENT      ?? "");

async function main() {
  const walletRaw = JSON.parse(fs.readFileSync(WALLET_PATH, "utf-8"));
  const authority  = Keypair.fromSecretKey(Uint8Array.from(walletRaw));

  const connection = new Connection(RPC_URL, "confirmed");
  const provider   = new anchor.AnchorProvider(
    connection,
    new anchor.Wallet(authority),
    { commitment: "confirmed" }
  );
  anchor.setProvider(provider);

  // Load IDL from target/idl
  const idl = JSON.parse(
    fs.readFileSync("./target/idl/lumina_vault.json", "utf-8")
  );
  const program = new anchor.Program(idl, provider);

  // ── Derive vault PDA ──────────────────────────────────────────────────
  const [vaultPDA, vaultBump] = PublicKey.findProgramAddressSync(
    [Buffer.from("vault"), authority.publicKey.toBuffer()],
    VAULT_PROGRAM
  );

  console.log("───────────────────────────────────────────────────");
  console.log("  Lumina — Initialize Vault");
  console.log("───────────────────────────────────────────────────");
  console.log(`  Authority:      ${authority.publicKey.toBase58()}`);
  console.log(`  Vault PDA:      ${vaultPDA.toBase58()}`);
  console.log(`  RWA Mint:       ${RWA_MINT.toBase58()}`);
  console.log(`  Agent:          ${AGENT_AUTHORITY.toBase58()}`);
  console.log(`  Fee Recipient:  ${FEE_RECIPIENT.toBase58()}`);
  console.log("───────────────────────────────────────────────────\n");

  const strategyConfig = {
    minRebalanceSpreadBps:  200,   // 2% minimum yield spread
    maxSingleAllocationBps: 8000,  // 80% max in one asset
    rebalanceCooldownSecs:  new anchor.BN(3600),  // 1 hour
    riskCircuitBreakerBps:  50,    // 0.5% de-peg triggers pause
    lastRebalanceTs:        new anchor.BN(0),
    minOracleConfidence:    80,
    padding:                Buffer.alloc(1),
  };

  const tx = await program.methods
    .initializeVault({
      agentAuthority: AGENT_AUTHORITY,
      feeRecipient:   FEE_RECIPIENT,
      strategyConfig,
    })
    .accounts({
      authority:    authority.publicKey,
      vaultState:   vaultPDA,
      rwaMint:      RWA_MINT,
      systemProgram: anchor.web3.SystemProgram.programId,
      tokenProgram:  TOKEN_2022_PROGRAM_ID,
    })
    .signers([authority])
    .rpc();

  console.log(`  ✅ Vault initialized!`);
  console.log(`  Signature:  ${tx}`);
  console.log(`  Vault PDA:  ${vaultPDA.toBase58()}`);
  console.log(`\n  Add to .env:`);
  console.log(`  VAULT_STATE_ADDRESS=${vaultPDA.toBase58()}\n`);
}

main().catch((err) => {
  console.error("❌ Error:", err.message ?? err);
  process.exit(1);
});
