import { PublicKey } from "@solana/web3.js";

export const VAULT_PROGRAM_ID = new PublicKey(
  process.env.NEXT_PUBLIC_VAULT_PROGRAM_ID ?? "LMNAVLTxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
);

export const KYC_HOOK_PROGRAM_ID = new PublicKey(
  process.env.NEXT_PUBLIC_KYC_HOOK_PROGRAM_ID ?? "LMNAHOOKxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
);

export const RWA_MINT = process.env.NEXT_PUBLIC_RWA_MINT
  ? new PublicKey(process.env.NEXT_PUBLIC_RWA_MINT)
  : null;

export const VAULT_SEEDS = {
  VAULT:   Buffer.from("vault"),
  LP_MINT: Buffer.from("lp-mint"),
} as const;

export const KYC_SEEDS = {
  KYC: Buffer.from("kyc"),
} as const;

/** Derive the vault PDA for a given authority */
export function deriveVaultPDA(authority: PublicKey): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [VAULT_SEEDS.VAULT, authority.toBuffer()],
    VAULT_PROGRAM_ID
  );
}

/** Derive the LP mint PDA for a given vault */
export function deriveLPMintPDA(vaultPDA: PublicKey): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [VAULT_SEEDS.LP_MINT, vaultPDA.toBuffer()],
    VAULT_PROGRAM_ID
  );
}

/** Derive the KYC record PDA for a given wallet */
export function deriveKYCPDA(wallet: PublicKey): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [KYC_SEEDS.KYC, wallet.toBuffer()],
    KYC_HOOK_PROGRAM_ID
  );
}
