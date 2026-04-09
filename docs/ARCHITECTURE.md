# Lumina — Technical Architecture

> **Solana Frontier Hackathon 2026** · Week 1 Submission

---

## System Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                        LUMINA PROTOCOL                          │
├──────────────────────┬──────────────────────┬───────────────────┤
│   TOKEN LAYER        │   VAULT LAYER         │   AGENT LAYER     │
│   (Token-2022)       │   (Anchor Programs)   │   (TEE / Olas)    │
│                      │                       │                   │
│ • Transfer Hook      │ • lumina_vault        │ • Yield monitor   │
│   (KYC-on-transfer)  │ • lumina_kyc_hook     │ • Rebalance logic │
│ • Confidential Tx    │ • ERC-4626 shares     │ • Oracle checks   │
│ • Metadata pointer   │ • Performance fees    │ • TEE signing     │
│ • Permanent delegate │ • Circuit breakers    │ • Olas keeper     │
└──────────────────────┴──────────────────────┴───────────────────┘
```

---

## Program Architecture

### `lumina_vault` (Strategy Vault)

The core vault program implementing an ERC-4626 style share accounting system.

| Instruction           | Authority     | Description                                   |
|-----------------------|---------------|-----------------------------------------------|
| `initialize_vault`    | Protocol      | Deploy a new strategy vault                   |
| `deposit`             | Any KYC'd user| Deposit RWA tokens, receive LP shares         |
| `withdraw`            | Share holder  | Burn LP shares, receive proportional assets   |
| `rebalance`           | Agent only    | Swap between RWA allocations via Jupiter CPI  |
| `harvest_fees`        | Anyone        | Collect 0.10% performance fee to treasury     |
| `set_paused`          | Authority     | Emergency circuit breaker                     |
| `update_agent_authority` | Authority  | Rotate TEE wallet key                         |
| `update_strategy_config` | Authority  | Adjust yield spread threshold, cooldowns      |

**PDA Seeds:**
```
vault_state:  ["vault",    authority_pubkey]
lp_mint:      ["lp-mint",  vault_state_pubkey]
```

### `lumina_kyc_hook` (Transfer Hook)

Registered as the Transfer Hook on every RWA mint. Called automatically by
the Token-2022 runtime on every token transfer — there is no bypass path.

| Instruction      | Authority  | Description                                   |
|------------------|------------|-----------------------------------------------|
| `execute`        | Token-2022 | Auto-called on transfer; blocks unverified    |
| `register_kyc`   | KYC oracle | Create verified KYC record for wallet         |
| `revoke_kyc`     | KYC oracle | Flag wallet as sanctioned                     |
| `renew_kyc`      | KYC oracle | Extend passport expiry                        |

**PDA Seeds:**
```
kyc_record:   ["kyc", wallet_pubkey]
```

---

## Token-2022 Extension Stack

The RWA wrapper mint is deployed with four extensions:

```
ExtensionType.TransferHook
  → program: lumina_kyc_hook
  → fires on: every transfer_checked call
  → blocks: unverified wallets, expired KYC, sanctioned jurisdictions

ExtensionType.ConfidentialTransferMint
  → proofs: ElGamal encryption (ZK)
  → hides: account balances from on-chain observers
  → protects: whale positions from front-running

ExtensionType.MetadataPointer
  → points to: self (mint account)
  → stores: name, symbol, asset type, issuer

ExtensionType.PermanentDelegate
  → authority: protocol multisig
  → use case: emergency regulatory freeze
```

---

## Share Accounting (ERC-4626 Style)

```
deposit:
  shares_out = amount_in * total_shares / total_assets
  (first deposit: shares_out = amount_in, establishing 1:1)

withdraw:
  assets_out = shares_in * total_assets / total_shares

performance_fee:
  fee = yield_generated * 10 / 10_000  (0.10%)
  yield_generated = current_assets - assets_at_last_harvest
```

All arithmetic uses `checked_*` operations. Any overflow returns
`LuminaError::MathOverflow` and rejects the transaction.

---

## Agent Authority Model

The `agent_authority` field in `VaultState` is the only pubkey that can
call `rebalance()`. This is set to one of:

1. **Marlin Oyster TEE** — a hardware-attested wallet running inside a
   Trusted Execution Environment. The private key never leaves the enclave.
   On-chain proof: TEE attestation report anchored via Solana Actions.

2. **Olas Keeper Network** — a decentralised keeper network where a
   threshold of keepers must co-sign the rebalance instruction. Eliminates
   single-point-of-failure. Preferred for mainnet.

3. **Devnet testing** — authority wallet used during development. Replaced
   before any real funds are involved.

---

## Rebalance Decision Logic

```
EVERY 30 SECONDS (agent tick):
  1. Fetch yield data from Helius RWA feed (Week 2)
  2. Validate oracle confidence ≥ 80/100
  3. Check cooldown: time_since_last_rebalance ≥ 3600s
  4. Calculate spread: target_yield - current_yield
  5. IF spread ≥ 200 bps (2%):
       a. Check allocation cap (max 80% in single asset)
       b. Sign rebalance() instruction with TEE key
       c. CPI → Jupiter Aggregator v7 for best-route swap
       d. Emit RebalanceTriggered event
  6. ELSE: log "spread too narrow, skipping"
```

---

## Security Properties

| Property | Mechanism |
|---|---|
| KYC cannot be bypassed | Transfer Hook runs inside Solana runtime |
| Agent cannot rug funds | Vault PDA owned by program, not EOA |
| Whale positions are private | Confidential Transfers (ZK ElGamal) |
| Stale oracle data rejected | `oracle_confidence < 80` → revert |
| Rapid rebalance spam blocked | 1-hour cooldown enforced on-chain |
| Emergency freeze available | `set_paused` + Permanent Delegate |
| Overflow-safe math | All arithmetic uses `checked_*` ops |

---

## Why Only Solana

- **Transfer Hooks** are a Token-2022 extension unique to Solana. There is
  no equivalent primitive on Ethereum for runtime-enforced KYC.

- **Confidential Transfers** use ZK proofs verified by the Solana runtime
  at near-zero cost. On Ethereum, ZK verification costs 200k–500k gas.

- **Firedancer/Agave throughput** (1M+ TPS theoretical) allows the agent
  to submit rebalance transactions in the same block as oracle updates,
  eliminating the MEV window that exists on slower chains.

- **Solana Actions & Blinks** (Week 4) enable one-click vault deployment
  directly from an X (Twitter) post — no DApp required.

---

## Week-by-Week Build Plan

| Week | Milestone |
|------|-----------|
| **1** (current) | Smart contracts, Token-2022 mint, KYC hook, test suite |
| **2** | Helius RWA yield feed, Pyth/Switchboard oracle integration, Jupiter CPI |
| **3** | TEE agent (Marlin Oyster), Olas keeper fallback, agent loop |
| **4** | Next.js frontend, Solana Actions/Blinks, "One-Click Deploy" on X |
| **5** | Pitch deck, demo video, mainnet dry-run, Colosseum submission |
