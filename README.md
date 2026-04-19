<div align="center">

# ✦ Lumina Protocol

**Agentic RWA Yield Optimizer on Solana**

[![CI](https://github.com/your-org/lumina/actions/workflows/ci.yml/badge.svg)](https://github.com/your-org/lumina/actions)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)
[![Solana](https://img.shields.io/badge/Solana-1.18-9945FF?logo=solana)](https://solana.com)
[![Anchor](https://img.shields.io/badge/Anchor-0.30.1-blue)](https://anchor-lang.com)

*Built for the [Solana Frontier Hackathon 2026](https://colosseum.org)*

</div>

---

## What Is Lumina?

Lumina is an autonomous wealth manager for Real World Assets (RWAs). Users deploy AI agents that:

- **Monitor** on-chain RWA yields (BlackRock BUIDL, Ondo Finance, WisdomTree, J.P. Morgan)
- **Rebalance** automatically when yield spreads exceed 2%
- **Protect** institutional positions with Solana Confidential Transfers (ZK proofs)
- **Enforce** KYC compliance at the token-transfer level via Token-2022 Transfer Hooks
- **Run 24/7** inside a Trusted Execution Environment — no browser tab required

---

## Repository Structure

```
lumina/
├── programs/
│   ├── lumina_vault/          # Strategy vault — deposits, withdrawals, rebalancing
│   │   └── src/
│   │       ├── lib.rs
│   │       ├── state.rs       # VaultState, StrategyConfig, params
│   │       ├── errors.rs
│   │       ├── events.rs
│   │       └── instructions/
│   │           ├── initialize.rs
│   │           ├── deposit.rs
│   │           ├── withdraw.rs
│   │           ├── rebalance.rs
│   │           ├── harvest.rs
│   │           └── admin.rs
│   └── lumina_kyc_hook/       # Token-2022 Transfer Hook — KYC-on-transfer
│       └── src/
│           ├── lib.rs
│           ├── state.rs       # KYCRecord
│           ├── errors.rs
│           ├── events.rs
│           └── instructions/
│               ├── execute.rs  # Auto-called by Token-2022 runtime
│               ├── register.rs
│               ├── revoke.rs
│               └── renew.rs
├── app/                       # Next.js 14 frontend (Week 4)
│   └── src/
│       ├── app/               # App Router pages
│       ├── components/        # UI components
│       ├── hooks/             # React Query + Anchor hooks
│       └── lib/               # Constants, formatters
├── scripts/
│   ├── create-rwa-mint.ts     # Deploy Token-2022 mint
│   ├── initialize-vault.ts    # Initialize vault on-chain
│   └── register-kyc.ts        # Register KYC record (devnet)
├── tests/
│   └── lumina_vault.ts        # Anchor integration tests
├── docs/
│   └── ARCHITECTURE.md        # Full technical spec
├── .env.example               # Environment variable template
├── Anchor.toml
└── Cargo.toml
```

---

## Prerequisites

| Tool | Version | Install |
|------|---------|---------|
| Rust | stable  | `curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs \| sh` |
| Solana CLI | 1.18.26 | `sh -c "$(curl -sSfL https://release.solana.com/v1.18.26/install)"` |
| Anchor CLI | 0.30.1  | `npm install -g @coral-xyz/anchor-cli@0.30.1` |
| Node.js | ≥ 20    | [nodejs.org](https://nodejs.org) |
| Yarn / npm | latest | included with Node |

---

## Quick Start

### 1. Clone and install

```bash
git clone https://github.com/your-org/lumina.git
cd lumina
npm install
```

### 2. Configure environment

```bash
cp .env.example .env
# Edit .env — set ANCHOR_WALLET to your keypair path
```

### 3. Generate a devnet keypair (skip if you have one)

```bash
solana-keygen new -o ~/.config/solana/id.json
solana airdrop 4 --url devnet
```

### 4. Build programs

```bash
anchor build
```

### 5. Run tests

```bash
anchor test
```

### 6. Deploy to devnet

```bash
anchor deploy --provider.cluster devnet
```

### 7. Create the RWA mint

```bash
ts-node scripts/create-rwa-mint.ts
# Copy the output RWA_MINT_ADDRESS to your .env
```

### 8. Initialize the vault

```bash
# Set AGENT_AUTHORITY and FEE_RECIPIENT in .env first
ts-node scripts/initialize-vault.ts
```

### 9. Run the frontend

```bash
cd app
npm install
npm run dev
# Open http://localhost:3000
```

---

## Smart Contract Architecture

### Token-2022 Extensions on the RWA Mint

```
┌────────────────────────────────────────────┐
│          RWA Token Mint (Token-2022)        │
│                                            │
│  TransferHook      → lumina_kyc_hook       │
│  ConfidentialMint  → ZK ElGamal proofs     │
│  MetadataPointer   → self                  │
│  PermanentDelegate → protocol multisig     │
└────────────────────────────────────────────┘
```

### KYC Transfer Hook Flow

Every token transfer triggers `lumina_kyc_hook::execute` inside the Solana
runtime. If either the sender or receiver lacks a valid KYC record, the
transfer is **rejected at the protocol level** — no workaround exists.

```
User calls transfer_checked()
         │
         ▼
Token-2022 runtime calls lumina_kyc_hook::execute()
         │
         ├─ source KYCRecord.is_verified?      → NO  → REJECT
         ├─ source KYCRecord.expiry > now?     → NO  → REJECT
         ├─ source sanctioned jurisdiction?    → YES → REJECT
         ├─ dest KYCRecord.is_verified?        → NO  → REJECT
         ├─ dest KYCRecord.expiry > now?       → NO  → REJECT
         └─ dest sanctioned jurisdiction?      → YES → REJECT
                                               → ALL PASS → APPROVE
```

### Vault Share Accounting

```
Deposit:   shares_out = amount_in × total_shares / total_assets
Withdraw:  assets_out = shares_in × total_assets / total_shares
Fee:       fee = yield_since_last_harvest × 0.001  (0.10%)
```

---

## Agent Logic

The rebalance agent runs inside a **Trusted Execution Environment (TEE)**
and is the only entity authorised to call `rebalance()` on-chain.

```
Every 30 seconds:
  1. Fetch RWA yield data from Helius (Week 2)
  2. Validate Pyth oracle confidence ≥ 80%
  3. Check on-chain cooldown (≥ 1 hour since last rebalance)
  4. Calculate yield spread across BUIDL / ONDO / WisdomTree
  5. If spread ≥ 200 bps → sign and submit rebalance tx
  6. CPI → Jupiter v7 for best execution route
```

---

## Business Model

| Revenue Stream | Rate | Trigger |
|----------------|------|---------|
| Performance fee | 0.10% | On yield generated, harvested permissionlessly |
| (Future) Strategy licensing | TBD | White-label vaults for institutions |

The 0.10% fee is enforced on-chain in `harvest_fees()` — it cannot be
circumvented or changed above 10% (1000 bps hard cap in contract).

---

## Security

- All arithmetic uses Rust `checked_*` operations — no overflow possible
- Vault funds are in a PDA owned by the program — no private key risk
- KYC compliance is enforced inside the Solana runtime, not off-chain
- Agent authority rotation available for incident response
- Emergency `set_paused` kills all deposits and withdrawals instantly
- Permanent Delegate allows regulatory freeze of the mint if required

**This is unaudited software. Do not use with real funds before a
professional security audit.**

---

## Roadmap

| Week | Status | Deliverable |
|------|--------|-------------|
| 1 | ✅ Done | Smart contracts, Token-2022, KYC hook, tests |
| 2 | 🔜 Next | Helius RWA feed, Pyth oracles, Jupiter CPI |
| 3 | ⏳ | TEE agent (Marlin Oyster), Olas keeper |
| 4 | ⏳ | Next.js UI, Solana Actions/Blinks |
| 5 | ⏳ | Pitch deck, demo video, submission |

---

## Contributing

1. Fork the repo
2. Create a feature branch: `git checkout -b feat/your-feature`
3. Commit with [Conventional Commits](https://conventionalcommits.org)
4. Open a pull request against `develop`

---

## License

MIT — see [LICENSE](./LICENSE)

---

<div align="center">
  <sub>Built with ♥ for the Solana Frontier Hackathon 2026</sub>
</div>
