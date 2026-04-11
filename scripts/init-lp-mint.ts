/**
 * scripts/init-lp-mint.ts
 *
 * Creates and initializes the LP share mint for a Lumina vault.
 * The LP mint is a standard SPL Token mint (not Token-2022) whose
 * mint authority is the vault PDA — only the vault program can mint
 * or burn shares.
 *
 * Must be run AFTER:
 *   1. anchor deploy
 *   2. ts-node scripts/create-rwa-mint.ts
 *   3. ts-node scripts/initialize-vault.ts
 *
 * Usage:
 *   ts-node scripts/init-lp-mint.ts
 */

import * as anchor from "@coral-xyz/anchor";
import {
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
  sendAndConfirmTransaction,
} from "@solana/web3.js";
import {
  TOKEN_PROGRAM_ID,
  MintLayout,
  createInitializeMintInstruction,
  getMinimumBalanceForRentExemptMint,
  MINT_SIZE,
  getAssociatedTokenAddressSync,
  createAssociatedTokenAccountInstruction,
  ASSOCIATED_TOKEN_PROGRAM_ID,
} from "@solana/spl-token";
import dotenv from "dotenv";
import fs from "fs";
import path from "path";

dotenv.config();

// ─── Config ───────────────────────────────────────────────────────────────────
const RPC_URL       = process.env.ANCHOR_PROVIDER_URL ?? "https://api.devnet.solana.com";
const WALLET_PATH   = process.env.ANCHOR_WALLET       ?? `${process.env.HOME}/.config/solana/id.json`;
const VAULT_PROG_ID = new PublicKey(process.env.VAULT_PROGRAM_ID ?? "LMNAVLTxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx");
const LP_DECIMALS   = 6;

async function main() {
  // ── Load wallet ────────────────────────────────────────────────────────
  const walletRaw = JSON.parse(fs.readFileSync(WALLET_PATH, "utf-8"));
  const authority  = Keypair.fromSecretKey(Uint8Array.from(walletRaw));
  const connection = new Connection(RPC_URL, "confirmed");

  // ── Derive vault PDA (must already exist) ─────────────────────────────
  const [vaultPDA] = PublicKey.findProgramAddressSync(
    [Buffer.from("vault"), authority.publicKey.toBuffer()],
    VAULT_PROG_ID
  );

  // ── Derive LP mint PDA ────────────────────────────────────────────────
  // seeds: ["lp-mint", vault_state_pubkey]
  // This PDA IS the mint account — no keypair needed.
  const [lpMintPDA, lpMintBump] = PublicKey.findProgramAddressSync(
    [Buffer.from("lp-mint"), vaultPDA.toBuffer()],
    VAULT_PROG_ID
  );

  console.log("───────────────────────────────────────────────────────");
  console.log("  Lumina — Initialize LP Share Mint");
  console.log("───────────────────────────────────────────────────────");
  console.log(`  Authority:   ${authority.publicKey.toBase58()}`);
  console.log(`  Vault PDA:   ${vaultPDA.toBase58()}`);
  console.log(`  LP Mint PDA: ${lpMintPDA.toBase58()}`);
  console.log(`  Decimals:    ${LP_DECIMALS}`);
  console.log("───────────────────────────────────────────────────────\n`");

  // ── Check vault exists ────────────────────────────────────────────────
  const vaultInfo = await connection.getAccountInfo(vaultPDA);
  if (!vaultInfo) {
    console.error("❌  Vault PDA not found on-chain.");
    console.error("    Run: ts-node scripts/initialize-vault.ts first");
    process.exit(1);
  }
  console.log("  ✓ Vault PDA found on-chain\n");

  // ── Check if LP mint already exists ───────────────────────────────────
  const existing = await connection.getAccountInfo(lpMintPDA);
  if (existing) {
    console.log("  ✅  LP mint already initialized — nothing to do.");
    console.log(`  LP Mint: ${lpMintPDA.toBase58()}\n`);
    saveDeployInfo(lpMintPDA, lpMintBump, null);
    return;
  }

  // ── Calculate rent ─────────────────────────────────────────────────────
  const lamports = await getMinimumBalanceForRentExemptMint(connection);

  // ── Build the Anchor program client ───────────────────────────────────
  const provider = new anchor.AnchorProvider(
    connection,
    new anchor.Wallet(authority),
    { commitment: "confirmed" }
  );
  anchor.setProvider(provider);

  // The LP mint is a PDA owned by lumina_vault, so we initialise it via
  // a CPI in the vault program. For devnet bootstrapping we use a direct
  // SystemProgram + spl-token approach instead.
  //
  // Step 1: Allocate the account via SystemProgram (vault PDA as owner)
  // Step 2: Initialize as SPL mint with vault PDA as mint_authority

  // NOTE: Because the LP mint PDA is owned by lumina_vault program,
  // the vault program must CPI to create it. For initial devnet setup
  // we provide an `init_lp_mint` instruction in the vault program.
  // The transaction below calls that instruction.

  const idl = JSON.parse(
    fs.readFileSync("./target/idl/lumina_vault.json", "utf-8")
  );
  const program = new anchor.Program(idl, provider);

  console.log("  Initializing LP mint via vault program...");

  const tx = await (program.methods as any)
    .initLpMint()
    .accounts({
      authority:        authority.publicKey,
      vaultState:       vaultPDA,
      lpMint:           lpMintPDA,
      systemProgram:    SystemProgram.programId,
      tokenProgram:     TOKEN_PROGRAM_ID,
      rent:             anchor.web3.SYSVAR_RENT_PUBKEY,
    })
    .signers([authority])
    .rpc();

  console.log(`\n  ✅  LP mint initialized!`);
  console.log(`  Signature:   ${tx}`);
  console.log(`  LP Mint PDA: ${lpMintPDA.toBase58()}`);
  console.log(`\n  Add to .env:`);
  console.log(`  LP_MINT_ADDRESS=${lpMintPDA.toBase58()}\n`);

  saveDeployInfo(lpMintPDA, lpMintBump, tx);
}

function saveDeployInfo(lpMintPDA: PublicKey, bump: number, sig: string | null) {
  const deployInfoPath = path.join(__dirname, "../.deploy-info.json");
  let deployInfo: Record<string, unknown> = {};
  try {
    deployInfo = JSON.parse(fs.readFileSync(deployInfoPath, "utf-8"));
  } catch {}

  deployInfo.lpMintAddress = lpMintPDA.toBase58();
  deployInfo.lpMintBump    = bump;
  if (sig) deployInfo.lpMintInitSig = sig;
  fs.writeFileSync(deployInfoPath, JSON.stringify(deployInfo, null, 2));
  console.log("  Deploy info saved to .deploy-info.json");
}

main().catch((err) => {
  console.error("\n❌  Error:", err.message ?? err);
  process.exit(1);
});
