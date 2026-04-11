# Lumina — Deployment Order (Devnet)

Run these steps **in order** after `anchor build`. Skipping steps or
running them out of order will cause confusing on-chain errors.

---

## Step 0 — Prerequisites

```bash
# Solana CLI configured for devnet
solana config set --url devnet

# Keypair funded with ≥ 3 SOL (scripts need rent + tx fees)
solana airdrop 4
solana balance
```

---

## Step 1 — Deploy programs

```bash
anchor deploy --provider.cluster devnet
```

Copy both program IDs from the output into your `.env`:
```
VAULT_PROGRAM_ID=<output>
KYC_HOOK_PROGRAM_ID=<output>
```

Also update `Anchor.toml` `[programs.devnet]` with these IDs.

---

## Step 2 — Create the RWA mint (Token-2022)

```bash
npm run setup:mint
# or: ts-node scripts/create-rwa-mint.ts
```

Copy `RWA_MINT_ADDRESS` from output into `.env`.

This creates a Token-2022 mint with:
- Transfer Hook → `lumina_kyc_hook`
- Confidential Transfers (ZK ElGamal)
- Metadata Pointer
- Permanent Delegate (emergency freeze)

---

## Step 3 — Initialize the vault

```bash
# Set these in .env first:
#   AGENT_AUTHORITY=<your TEE wallet pubkey>
#   FEE_RECIPIENT=<treasury wallet pubkey>

npm run setup:vault
# or: ts-node scripts/initialize-vault.ts
```

Copy `VAULT_STATE_ADDRESS` from output into `.env`.

---

## Step 4 — Initialize the LP share mint

```bash
npm run setup:lp-mint
# or: ts-node scripts/init-lp-mint.ts
```

This creates the LP mint PDA (`["lp-mint", vault_state]`) with
mint authority = vault PDA. Only vault program logic can issue shares.

Copy `LP_MINT_ADDRESS` from output into `.env`.

---

## Step 5 — Register ExtraAccountMetaList on the Transfer Hook

**This step is required for any token transfer to succeed.**

```bash
npm run setup:hook
# or: ts-node scripts/init-extra-account-meta-list.ts
```

This registers the two KYC PDA accounts with the Token-2022 runtime
so the hook knows which extra accounts to validate on every transfer.
Without this, transfers fail with "missing required account."

---

## Step 6 — Register a KYC record (devnet testing)

```bash
# Verify your own wallet for testing:
WALLET_TO_VERIFY=$(solana address) ts-node scripts/register-kyc.ts
```

In production this is called by the Quadrata/Civic oracle after
off-chain identity verification.

---

## Step 7 — Run the frontend

```bash
cd app
npm install
npm run dev
# → http://localhost:3000
```

---

## One-command setup (Steps 2–5)

After deploying programs and setting `.env`, you can run:

```bash
npm run setup:all
```

This runs mint creation → vault init → LP mint init → hook init in sequence.

---

## Verification

After all steps, verify on-chain state:

```bash
# Check vault state
solana account $VAULT_STATE_ADDRESS

# Check LP mint
solana account $LP_MINT_ADDRESS

# Check ExtraAccountMetaList
solana account $(ts-node -e "
  const { PublicKey } = require('@solana/web3.js');
  const mint = new PublicKey(process.env.RWA_MINT_ADDRESS);
  const hook = new PublicKey(process.env.KYC_HOOK_PROGRAM_ID);
  const [pda] = PublicKey.findProgramAddressSync(
    [Buffer.from('extra-account-metas'), mint.toBuffer()], hook
  );
  console.log(pda.toBase58());
")
```
