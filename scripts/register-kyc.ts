/**
 * scripts/register-kyc.ts
 *
 * Registers a KYC record for a wallet via the lumina_kyc_hook program.
 * In production this is called by the Quadrata / Civic oracle after
 * off-chain identity verification. For devnet testing you can run it
 * manually as the KYC oracle.
 *
 * Usage:
 *   WALLET_TO_VERIFY=<pubkey> ts-node scripts/register-kyc.ts
 */

import * as anchor from "@coral-xyz/anchor";
import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import dotenv from "dotenv";
import fs from "fs";

dotenv.config();

const RPC_URL       = process.env.ANCHOR_PROVIDER_URL ?? "https://api.devnet.solana.com";
const ORACLE_PATH   = process.env.KYC_ORACLE_KEYPAIR  ?? process.env.ANCHOR_WALLET ?? `${process.env.HOME}/.config/solana/id.json`;
const HOOK_PROGRAM  = new PublicKey(process.env.KYC_HOOK_PROGRAM_ID ?? "LMNAHOOKxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx");
const TARGET_WALLET = new PublicKey(process.env.WALLET_TO_VERIFY ?? "");

async function main() {
  const oracleRaw = JSON.parse(fs.readFileSync(ORACLE_PATH, "utf-8"));
  const oracle     = Keypair.fromSecretKey(Uint8Array.from(oracleRaw));
  const connection = new Connection(RPC_URL, "confirmed");

  const provider = new anchor.AnchorProvider(
    connection,
    new anchor.Wallet(oracle),
    { commitment: "confirmed" }
  );
  anchor.setProvider(provider);

  const idl     = JSON.parse(fs.readFileSync("./target/idl/lumina_kyc_hook.json", "utf-8"));
  const program = new anchor.Program(idl, provider);

  const [kycPDA] = PublicKey.findProgramAddressSync(
    [Buffer.from("kyc"), TARGET_WALLET.toBuffer()],
    HOOK_PROGRAM
  );

  // One year from now
  const expiryTs = Math.floor(Date.now() / 1000) + 365 * 24 * 60 * 60;

  console.log("───────────────────────────────────────────────────");
  console.log("  Lumina — Register KYC");
  console.log("───────────────────────────────────────────────────");
  console.log(`  Oracle:   ${oracle.publicKey.toBase58()}`);
  console.log(`  Wallet:   ${TARGET_WALLET.toBase58()}`);
  console.log(`  KYC PDA:  ${kycPDA.toBase58()}`);
  console.log(`  Expiry:   ${new Date(expiryTs * 1000).toISOString()}`);
  console.log("───────────────────────────────────────────────────\n");

  const tx = await program.methods
    .registerKyc({
      jurisdiction:     [85, 83],  // "US" as byte array
      expiryTimestamp:  new anchor.BN(expiryTs),
      provider:         0,          // 0 = Quadrata
      tier:             0,          // 0 = Retail
    })
    .accounts({
      kycOracle:     oracle.publicKey,
      wallet:        TARGET_WALLET,
      kycRecord:     kycPDA,
      systemProgram: anchor.web3.SystemProgram.programId,
    })
    .signers([oracle])
    .rpc();

  console.log(`  ✅ KYC registered!`);
  console.log(`  Signature:  ${tx}`);
  console.log(`  KYC PDA:    ${kycPDA.toBase58()}\n`);
}

main().catch((err) => {
  console.error("❌ Error:", err.message ?? err);
  process.exit(1);
});
