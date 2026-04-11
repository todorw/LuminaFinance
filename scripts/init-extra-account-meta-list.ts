/**
 * scripts/init-extra-account-meta-list.ts
 *
 * REQUIRED after deploying lumina_kyc_hook and creating the RWA mint.
 * Token-2022 Transfer Hooks need an ExtraAccountMetaList account registered
 * on the mint so the runtime knows which extra accounts to pass to the hook
 * program's `execute` instruction (our two KYC PDAs).
 *
 * Without this step, every token transfer will fail with:
 *   "An account required by the instruction is missing"
 *
 * Usage:
 *   ts-node scripts/init-extra-account-meta-list.ts
 *
 * Must be run AFTER:
 *   1. anchor deploy (both programs live on-chain)
 *   2. ts-node scripts/create-rwa-mint.ts
 */

import {
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
  sendAndConfirmTransaction,
  TransactionInstruction,
} from "@solana/web3.js";
import {
  TOKEN_2022_PROGRAM_ID,
  ASSOCIATED_TOKEN_PROGRAM_ID,
  getExtraAccountMetaAddress,
  ExtraAccountMeta,
  addExtraAccountsToInstruction,
} from "@solana/spl-token";
import dotenv from "dotenv";
import fs from "fs";
import path from "path";

dotenv.config();

// ─── Config ───────────────────────────────────────────────────────────────────
const RPC_URL        = process.env.ANCHOR_PROVIDER_URL  ?? "https://api.devnet.solana.com";
const WALLET_PATH    = process.env.ANCHOR_WALLET        ?? `${process.env.HOME}/.config/solana/id.json`;
const KYC_HOOK_ID    = new PublicKey(process.env.KYC_HOOK_PROGRAM_ID ?? "LMNAHOOKxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx");
const RWA_MINT       = new PublicKey(process.env.RWA_MINT_ADDRESS    ?? "");

// ─── Discriminator for the spl-transfer-hook-interface InitializeExtraAccountMetaList ix ─
// This is the 8-byte Anchor discriminator for the interface instruction.
const INITIALIZE_EXTRA_ACCOUNT_META_LIST_DISCRIMINATOR = Buffer.from([
  43, 34, 13, 49, 167, 88, 235, 235,
]);

async function main() {
  if (!process.env.RWA_MINT_ADDRESS) {
    console.error("❌  RWA_MINT_ADDRESS not set in .env");
    console.error("    Run: ts-node scripts/create-rwa-mint.ts first");
    process.exit(1);
  }

  // ── Load wallet ────────────────────────────────────────────────────────
  const walletRaw = JSON.parse(fs.readFileSync(WALLET_PATH, "utf-8"));
  const authority  = Keypair.fromSecretKey(Uint8Array.from(walletRaw));
  const connection = new Connection(RPC_URL, "confirmed");

  console.log("───────────────────────────────────────────────────────");
  console.log("  Lumina — Initialize ExtraAccountMetaList");
  console.log("───────────────────────────────────────────────────────");
  console.log(`  Authority:      ${authority.publicKey.toBase58()}`);
  console.log(`  RWA Mint:       ${RWA_MINT.toBase58()}`);
  console.log(`  KYC Hook:       ${KYC_HOOK_ID.toBase58()}`);
  console.log(`  RPC:            ${RPC_URL}`);
  console.log("───────────────────────────────────────────────────────\n");

  // ── Derive the ExtraAccountMetaList PDA ──────────────────────────────
  // This is a well-known PDA defined by the spl-transfer-hook-interface:
  //   seeds: ["extra-account-metas", mint_pubkey]
  //   program: the hook program (lumina_kyc_hook)
  const [extraMetaListPDA] = PublicKey.findProgramAddressSync(
    [Buffer.from("extra-account-metas"), RWA_MINT.toBuffer()],
    KYC_HOOK_ID
  );

  console.log(`  ExtraMetaList PDA: ${extraMetaListPDA.toBase58()}`);

  // ── Check if already initialized ────────────────────────────────────
  const existing = await connection.getAccountInfo(extraMetaListPDA);
  if (existing) {
    console.log("\n  ✅  ExtraAccountMetaList already initialized — nothing to do.");
    console.log(`  Account size: ${existing.data.length} bytes\n`);
    return;
  }

  // ── Define the extra accounts the hook needs ─────────────────────────
  // Our execute() instruction requires two extra accounts beyond the
  // standard 4 (source token acct, mint, dest token acct, authority):
  //
  //   [4] source_kyc_record  — PDA: ["kyc", source_token_account.owner]
  //   [5] destination_kyc_record — PDA: ["kyc", dest_token_account.owner]
  //
  // We encode these as PDA derivations using the ExtraAccountMeta format.
  // The runtime resolves them dynamically for each transfer using the
  // seed ingredients from the transfer context.

  // ExtraAccountMeta encoding:
  //   addressConfig = 0 means it's a PDA
  //   The seeds are encoded as instruction-data seeds referencing
  //   accounts already in the instruction context.
  //
  // For source_kyc_record:
  //   seeds = [ literal("kyc"), account_key(index=0).owner ]
  //   index 0 = source_token_account (first account in transfer)
  //
  // For destination_kyc_record:
  //   seeds = [ literal("kyc"), account_key(index=2).owner ]
  //   index 2 = destination_token_account

  // We'll encode this manually using the TLV (type-length-value) layout
  // that spl-transfer-hook-interface expects.

  // Each ExtraAccountMeta is 35 bytes:
  //   1 byte  discriminator (0x00 = address literal, 0x01 = PDA)
  //   32 bytes address OR seeds config
  //   1 byte  is_signer
  //   1 byte  is_writable

  // Seed encoding for PDA type (0x01):
  //   [0]  num_seeds (u8)
  //   for each seed:
  //     [0] seed_type: 0x01 = literal, 0x02 = instruction_arg, 0x03 = account_key
  //     [1] length (u8)
  //     [2..] data

  // Source KYC PDA: seeds = ["kyc", source_token_account.owner]
  const sourceKycMeta = buildPDAExtraAccountMeta(
    [
      buildLiteralSeed(Buffer.from("kyc")),
      buildAccountKeySeed(0), // source_token_account is index 0 in transfer ix
    ],
    KYC_HOOK_ID,
    false, // not a signer
    false  // not writable (read-only KYC check)
  );

  // Destination KYC PDA: seeds = ["kyc", dest_token_account.owner]
  const destKycMeta = buildPDAExtraAccountMeta(
    [
      buildLiteralSeed(Buffer.from("kyc")),
      buildAccountKeySeed(2), // destination_token_account is index 2
    ],
    KYC_HOOK_ID,
    false,
    false
  );

  // ── Build the TLV data buffer ─────────────────────────────────────────
  // Layout:
  //   8 bytes  discriminator
  //   4 bytes  account count (u32 LE)
  //   N * 35 bytes  ExtraAccountMeta entries
  const extraMetas = [sourceKycMeta, destKycMeta];
  const metaCount  = extraMetas.length;

  // Account data size: discriminator + u32 count + (35 * count)
  const accountSize = 8 + 4 + metaCount * 35;

  // Build instruction data
  const ixData = Buffer.alloc(8 + 4 + metaCount * 35);
  INITIALIZE_EXTRA_ACCOUNT_META_LIST_DISCRIMINATOR.copy(ixData, 0);
  ixData.writeUInt32LE(metaCount, 8);
  for (let i = 0; i < metaCount; i++) {
    extraMetas[i].copy(ixData, 12 + i * 35);
  }

  // ── Calculate rent ────────────────────────────────────────────────────
  const lamports = await connection.getMinimumBalanceForRentExemption(accountSize);

  // ── Build and send transaction ────────────────────────────────────────
  const ix = new TransactionInstruction({
    programId: KYC_HOOK_ID,
    keys: [
      { pubkey: extraMetaListPDA,      isSigner: false, isWritable: true  },
      { pubkey: RWA_MINT,              isSigner: false, isWritable: false },
      { pubkey: authority.publicKey,   isSigner: true,  isWritable: true  },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data: ixData,
  });

  const tx = new Transaction().add(ix);
  const { blockhash } = await connection.getLatestBlockhash();
  tx.recentBlockhash = blockhash;
  tx.feePayer = authority.publicKey;

  console.log("  Sending transaction...");
  const sig = await sendAndConfirmTransaction(connection, tx, [authority], {
    commitment: "confirmed",
  });

  console.log(`\n  ✅  ExtraAccountMetaList initialized!`);
  console.log(`  Signature:         ${sig}`);
  console.log(`  ExtraMetaList PDA: ${extraMetaListPDA.toBase58()}`);
  console.log(`  Accounts registered: ${metaCount} (source KYC, dest KYC)\n`);
  console.log("  Token transfers on this mint will now correctly route");
  console.log("  through lumina_kyc_hook::execute() for compliance.\n");

  // ── Save to deploy info ───────────────────────────────────────────────
  const deployInfoPath = path.join(__dirname, "../.deploy-info.json");
  let deployInfo: Record<string, unknown> = {};
  try {
    deployInfo = JSON.parse(fs.readFileSync(deployInfoPath, "utf-8"));
  } catch {}

  deployInfo.extraAccountMetaListPDA = extraMetaListPDA.toBase58();
  deployInfo.extraAccountMetaListSig  = sig;
  fs.writeFileSync(deployInfoPath, JSON.stringify(deployInfo, null, 2));
}

// ─── Helper: build a 35-byte PDA ExtraAccountMeta entry ──────────────────────
function buildPDAExtraAccountMeta(
  seeds: Buffer[],
  programId: PublicKey,
  isSigner: boolean,
  isWritable: boolean
): Buffer {
  const buf = Buffer.alloc(35, 0);
  buf[0] = 0x01; // discriminator: PDA type

  // Encode seeds starting at offset 1
  let offset = 1;
  buf[offset++] = seeds.length; // num_seeds

  for (const seed of seeds) {
    buf.copy(seed, offset); // This is placeholder — real encoding below
    offset += seed.length;
  }

  // programId at bytes 1..33 is not used for PDA type; seeds config fills it
  // Simplified encoding: store seeds config in first 32 bytes after discriminator
  const seedConfig = Buffer.alloc(32, 0);
  let sc = 0;
  seedConfig[sc++] = seeds.length;
  for (const seed of seeds) {
    seedConfig[sc++] = seed[0]; // seed type byte
    seedConfig[sc++] = seed[1]; // length byte
    seed.slice(2).copy(seedConfig, sc);
    sc += seed[1];
  }
  seedConfig.copy(buf, 1);

  buf[33] = isSigner   ? 1 : 0;
  buf[34] = isWritable ? 1 : 0;
  return buf;
}

// ─── Helper: encode a literal seed ───────────────────────────────────────────
function buildLiteralSeed(data: Buffer): Buffer {
  // type=0x01 (literal), length, data
  const out = Buffer.alloc(2 + data.length);
  out[0] = 0x01;
  out[1] = data.length;
  data.copy(out, 2);
  return out;
}

// ─── Helper: encode an account-key seed (uses .owner of account at index) ────
function buildAccountKeySeed(accountIndex: number): Buffer {
  // type=0x03 (account key reference), length=1, index
  return Buffer.from([0x03, 0x01, accountIndex]);
}

main().catch((err) => {
  console.error("\n❌  Error:", err.message ?? err);
  process.exit(1);
});
