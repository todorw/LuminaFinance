/**
 * scripts/create-rwa-mint.ts
 *
 * Deploys a Token-2022 mint with the following extensions:
 *   • Transfer Hook  → lumina_kyc_hook (KYC-on-Transfer compliance)
 *   • Confidential Transfer → ElGamal ZK proofs for hidden balances
 *   • Metadata Pointer → on-chain token metadata
 *   • Permanent Delegate → emergency freeze authority
 *
 * Usage:
 *   ts-node scripts/create-rwa-mint.ts
 *
 * Environment variables (see .env.example):
 *   ANCHOR_WALLET   — path to your keypair JSON file
 *   ANCHOR_PROVIDER_URL — RPC endpoint
 *   KYC_HOOK_PROGRAM_ID — deployed lumina_kyc_hook program ID
 */

import * as anchor from "@coral-xyz/anchor";
import {
  Connection,
  Keypair,
  SystemProgram,
  Transaction,
  sendAndConfirmTransaction,
} from "@solana/web3.js";
import {
  ExtensionType,
  TOKEN_2022_PROGRAM_ID,
  createInitializeMintInstruction,
  createInitializeTransferHookInstruction,
  createInitializeConfidentialTransferMintInstruction,
  createInitializeMetadataPointerInstruction,
  createInitializePermanentDelegateInstruction,
  getMintLen,
  getAssociatedTokenAddressSync,
  createAssociatedTokenAccountInstruction,
  ASSOCIATED_TOKEN_PROGRAM_ID,
} from "@solana/spl-token";
import { PublicKey } from "@solana/web3.js";
import dotenv from "dotenv";
import fs from "fs";
import path from "path";

dotenv.config();

// ─── Config ───────────────────────────────────────────────────────────────────
const RPC_URL          = process.env.ANCHOR_PROVIDER_URL ?? "https://api.devnet.solana.com";
const WALLET_PATH      = process.env.ANCHOR_WALLET       ?? `${process.env.HOME}/.config/solana/id.json`;
const KYC_HOOK_PROGRAM = new PublicKey(
  process.env.KYC_HOOK_PROGRAM_ID ?? "LMNAHOOKxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
);
const TOKEN_DECIMALS   = 6;  // Match USDC / most stablecoins

async function main() {
  // ── Load wallet ────────────────────────────────────────────────────────
  const walletRaw = JSON.parse(fs.readFileSync(WALLET_PATH, "utf-8"));
  const authority  = Keypair.fromSecretKey(Uint8Array.from(walletRaw));

  const connection = new Connection(RPC_URL, "confirmed");
  const mintKeypair = Keypair.generate();

  console.log("───────────────────────────────────────────────────");
  console.log("  Lumina — Create RWA Mint (Token-2022)");
  console.log("───────────────────────────────────────────────────");
  console.log(`  Authority:    ${authority.publicKey.toBase58()}`);
  console.log(`  Mint address: ${mintKeypair.publicKey.toBase58()}`);
  console.log(`  KYC Hook:     ${KYC_HOOK_PROGRAM.toBase58()}`);
  console.log(`  RPC:          ${RPC_URL}`);
  console.log("───────────────────────────────────────────────────\n");

  // ── Calculate space needed for all extensions ─────────────────────────
  const extensions: ExtensionType[] = [
    ExtensionType.TransferHook,
    ExtensionType.ConfidentialTransferMint,
    ExtensionType.MetadataPointer,
    ExtensionType.PermanentDelegate,
  ];

  const mintLen    = getMintLen(extensions);
  const lamports   = await connection.getMinimumBalanceForRentExemption(mintLen);

  console.log(`  Mint account size: ${mintLen} bytes`);
  console.log(`  Rent:              ${lamports / anchor.web3.LAMPORTS_PER_SOL} SOL\n`);

  // ── Build transaction ─────────────────────────────────────────────────
  const tx = new Transaction().add(
    // 1. Allocate mint account
    SystemProgram.createAccount({
      fromPubkey:     authority.publicKey,
      newAccountPubkey: mintKeypair.publicKey,
      space:          mintLen,
      lamports,
      programId:      TOKEN_2022_PROGRAM_ID,
    }),

    // 2. Register Transfer Hook → lumina_kyc_hook
    createInitializeTransferHookInstruction(
      mintKeypair.publicKey,
      authority.publicKey,
      KYC_HOOK_PROGRAM,
      TOKEN_2022_PROGRAM_ID
    ),

    // 3. Confidential Transfers (ZK ElGamal proofs)
    //    auto_approve_new_accounts = true for MVP; tighten post-launch
    createInitializeConfidentialTransferMintInstruction(
      mintKeypair.publicKey,
      authority.publicKey,
      true,  // autoApproveNewAccounts
      TOKEN_2022_PROGRAM_ID
    ),

    // 4. Metadata pointer → self (metadata stored on the mint account)
    createInitializeMetadataPointerInstruction(
      mintKeypair.publicKey,
      authority.publicKey,
      mintKeypair.publicKey,
      TOKEN_2022_PROGRAM_ID
    ),

    // 5. Permanent delegate → authority (emergency freeze / burn)
    createInitializePermanentDelegateInstruction(
      mintKeypair.publicKey,
      authority.publicKey,
      TOKEN_2022_PROGRAM_ID
    ),

    // 6. Initialize the mint itself
    createInitializeMintInstruction(
      mintKeypair.publicKey,
      TOKEN_DECIMALS,
      authority.publicKey,
      null,   // freeze authority (handled by permanent delegate)
      TOKEN_2022_PROGRAM_ID
    )
  );

  // ── Send ──────────────────────────────────────────────────────────────
  console.log("  Sending transaction...");
  const sig = await sendAndConfirmTransaction(
    connection,
    tx,
    [authority, mintKeypair],
    { commitment: "confirmed" }
  );

  console.log(`  ✅ Mint created!`);
  console.log(`  Signature:    ${sig}`);
  console.log(`  Mint address: ${mintKeypair.publicKey.toBase58()}`);
  console.log(`\n  Add this to your .env:`);
  console.log(`  RWA_MINT_ADDRESS=${mintKeypair.publicKey.toBase58()}\n`);

  // ── Save mint address for other scripts ──────────────────────────────
  const deployInfo = {
    mintAddress:  mintKeypair.publicKey.toBase58(),
    authority:    authority.publicKey.toBase58(),
    kycHook:      KYC_HOOK_PROGRAM.toBase58(),
    decimals:     TOKEN_DECIMALS,
    network:      RPC_URL.includes("devnet") ? "devnet" : "mainnet",
    createdAt:    new Date().toISOString(),
    signature:    sig,
  };

  fs.writeFileSync(
    path.join(__dirname, "../.deploy-info.json"),
    JSON.stringify(deployInfo, null, 2)
  );
  console.log("  Deploy info saved to .deploy-info.json");
}

main().catch((err) => {
  console.error("\n❌ Error:", err.message ?? err);
  process.exit(1);
});
