<div align="center">

# ✦ Lumina Finance

**Agentic RWA Yield Optimizer on Solana**

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)
[![Solana](https://img.shields.io/badge/Solana-1.18-9945FF?logo=solana)](https://solana.com)
[![Anchor](https://img.shields.io/badge/Anchor-0.29.0-blue)](https://anchor-lang.com)

*Built for the [Solana Frontier Hackathon 2026](https://colosseum.org)*

</div>

---

## What is Lumina?

Lumina is an autonomous wealth manager for Real World Assets (RWAs). Users deploy AI agents that:

- **Monitor** on-chain RWA yields (BlackRock BUIDL, Ondo Finance, WisdomTree, J.P. Morgan) via Helius
- **Rebalance** automatically when yield spreads exceed 2%, validated by Pyth oracle on-chain
- **Protect** positions with Solana Confidential Transfers (ZK ElGamal proofs)
- **Enforce** KYC at the token-transfer level via Token-2022 Transfer Hooks (no bypass possible)
- **Run 24/7** inside a Trusted Execution Environment (Marlin Oyster) — no browser required
- **Deploy in one click** via Solana Actions & Blinks directly from X (Twitter)

---

## Repository Structure

```
lumina/
├── programs/
│   ├── lumina_vault/          # Strategy vault — ERC-4626 shares, rebalance, fees
│   └── lumina_kyc_hook/       # Token-2022 Transfer Hook — KYC-on-transfer
│
├── services/
│   ├── helius-listener/       # Week 2 — RWA yield data, Helius webhooks, REST API
│   └── tee-agent/             # Week 3 — Autonomous rebalancer, Marlin Oyster TEE
│       └── Dockerfile         # Deploy to Marlin Oyster enclave
│
├── agent/                     # Week 2 — Simple agent loop (pre-TEE)
│
├── app/                       # Week 4 — Next.js 14 premium frontend
│   └── src/
│       ├── app/
│       │   └── api/
│       │       ├── action/    # Solana Actions & Blinks endpoint
│       │       └── yields/    # Yield data proxy
│       ├── components/
│       │   ├── dashboard/     # StatsBar, BlinksSection
│       │   ├── HeroSection    # Live APY in header
│       │   ├── VaultCard      # Deposit / withdraw
│       │   ├── AgentStatus    # Live agent activity
│       │   ├── YieldChart     # Recharts live yield graph
│       │   └── AllocationPanel # Portfolio breakdown
│       └── hooks/
│           ├── useYieldData   # Live yield polling
│           └── useVaultState  # On-chain vault state
│
├── scripts/                   # Deployment scripts (6 total)
├── tests/                     # Anchor test suites (all 4 weeks)
├── docs/                      # Architecture, deploy guides
├── .env.example               # All environment variables documented
├── Anchor.toml
└── Cargo.toml
```

---

## Quick Start

### Prerequisites

| Tool | Version |
|---|---|
| Rust | stable |
| Solana CLI | 1.18.26 |
| Anchor CLI | 0.29.0 |
| Node.js | ≥ 20 |

### Install

```bash
git clone https://github.com/TodorW/LuminaFinance.git
cd lumina
cp .env.example .env
npm run install:all
```

### Build & Test Programs

```bash
anchor build
anchor test
```

### Run Everything Locally

```bash
npm run dev
```

This starts:
- `http://localhost:3000` — Next.js frontend
- `http://localhost:3001` — Helius listener (yield data API)
- `http://localhost:3002` — TEE agent (rebalancer + attestation)

### Deploy to Devnet

```bash
# 1. Deploy programs
anchor deploy --provider.cluster devnet

# 2. Update program IDs in Anchor.toml and .env, then:
npm run setup:all

# 3. Register your wallet for KYC testing
WALLET_TO_VERIFY=$(solana address) ts-node scripts/register-kyc.ts
```

---

## How It Works

### Smart Contract Layer (Week 1)

Two Anchor programs handle everything on-chain:

**`lumina_vault`** — ERC-4626 style vault with:
- Deposit / withdraw with LP share accounting
- Agent-controlled rebalancing (only the registered TEE pubkey can call this)
- 0.10% performance fee harvested permissionlessly
- Emergency pause + permanent delegate for regulatory compliance

**`lumina_kyc_hook`** — Token-2022 Transfer Hook that:
- Fires on **every token transfer** at the Solana runtime level
- Blocks transfers if either party lacks a valid KYC record
- Checks expiry, sanctions list, and jurisdiction — no bypass possible

### Data Layer (Week 2)

**Helius Listener** (`services/helius-listener/`):
- Registers a webhook with Helius for all tracked RWA mints
- Parses Enhanced Transaction events into yield data
- Serves `/yields`, `/spreads`, `/health` REST API
- Works without a Helius key — seeds realistic data for development

**On-chain Pyth validation** (in `rebalance.rs`):
- Reads Pyth price accounts directly — agent cannot fake confidence
- Validates magic bytes, Trading status, price normalisation
- De-peg circuit breaker: if either asset depegs by ≥0.5%, vault pauses

### TEE Agent (Week 3)

**`services/tee-agent/`**:
- Generates keypair *inside* Marlin Oyster enclave — private key never leaves
- Attestation endpoint proves code is running unmodified
- Evaluates rebalance conditions every 30 seconds
- Gets Jupiter v6 quote → validates Pyth → submits on-chain tx
- Falls back to local-dev mode (`IS_TEE=false`) for development

### Frontend & Blinks (Week 4)

**Next.js 14 app** (`app/`):
- Premium dark fintech UI (not a DeFi app)
- Live yield chart from Helius listener (15s polling)
- Allocation panel with real-time spread alerts
- Agent status with live health polling

**Solana Actions** (`/api/action`):
- Implements full Blinks spec — GET metadata + POST transaction
- Three strategies: Yield-Max, Conservative, T-Bill Only
- Share a URL on X → Phantom renders vault deployment inline
- One signature = vault deployed + agent activated

---

## Blinks

Share on X to let anyone deploy a Lumina vault:

```
Deploy an autonomous RWA vault 👇

https://lumina.finance/api/action?strategy=yield-max
```

Test locally with Dialect:
```
https://dial.to/?action=solana-action:http://localhost:3000/api/action
```

---

## Business Model

| Stream | Rate | Mechanism |
|---|---|---|
| Performance fee | 0.10% | On yield generated, `harvest_fees()` permissionless |
| Strategy licensing | TBD | White-label vaults for institutions (post-hackathon) |

---

## Weekly Milestones

| Week | Status | Deliverable |
|---|---|---|
| **1** | ✅ | Smart contracts, Token-2022 mint, KYC hook, test suite |
| **2** | ✅ | Helius RWA feed, Pyth oracle on-chain, Jupiter CPI wired |
| **3** | ✅ | TEE agent (Marlin Oyster), attestation endpoint, Jupiter quote API |
| **4** | ✅ | Next.js UI, Solana Actions/Blinks, one-click deploy from X |

---

## Why Only Solana

- **Transfer Hooks** (Token-2022) — runtime-enforced KYC with no bypass path. No equivalent on Ethereum.
- **Confidential Transfers** — ZK ElGamal proofs verified by the runtime at near-zero cost. Ethereum ZK verification costs 200k–500k gas.
- **Firedancer/Agave throughput** — agent submits rebalance in the same block as oracle update. Zero MEV window.
- **Solana Actions/Blinks** — native protocol for one-click on-chain actions from social media. No equivalent elsewhere.

---

## License

MIT — see [LICENSE](./LICENSE)

---

<div align="center">
  <sub>Built for the Solana Frontier Hackathon 2026</sub>
</div>
