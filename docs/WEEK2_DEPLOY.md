# Lumina — Week 2 Deployment Guide

## What Week 2 Added

| Component | What it does |
|---|---|
| `services/helius-listener/` | Receives real-time RWA events from Helius, serves yield API |
| `agent/` | Polls yields every 30s, submits rebalance txs when spread ≥ 200bps |
| `programs/.../rebalance.rs` | Now validates Pyth oracle accounts on-chain (no longer trusts agent input) |
| `programs/.../jupiter_cpi.rs` | Jupiter v6 CPI module (wired, needs route accounts from Jupiter API) |
| `app/src/hooks/useYieldData.ts` | Frontend pulls live yields from listener every 15s |
| Updated `YieldChart`, `AllocationPanel`, `AgentStatus` | All show live data |

---

## Running Week 2 Locally

### Prerequisites
- Week 1 fully deployed (programs on devnet, vault initialized)
- Node.js ≥ 20

### Step 1 — Install Week 2 dependencies

```bash
npm run week2:install
# installs deps for services/helius-listener and agent
```

### Step 2 — Start the Helius listener

```bash
npm run listener:dev
# Starts on http://localhost:3001
# Works without a Helius API key — uses seeded data
```

Verify it's running:
```bash
curl http://localhost:3001/yields
curl http://localhost:3001/health
curl http://localhost:3001/spreads
```

### Step 3 — Start the agent

```bash
npm run agent:dev
# Polls yields every 30s
# Logs rebalance signals when spread ≥ 200bps
# Actually submits txs if VAULT_STATE_ADDRESS is set in .env
```

### Step 4 — Start the frontend

```bash
npm run app:dev
# http://localhost:3000
# YieldChart now shows live data from the listener
```

### Or run everything at once

```bash
npm run week2:start
# Starts listener + agent + frontend concurrently
```

---

## Adding a Real Helius API Key (Optional for Week 2)

1. Sign up at [helius.xyz](https://helius.xyz) — free tier gives 100k requests/month
2. Add to `.env`:
   ```
   HELIUS_API_KEY=your_key_here
   ```
3. For local development, expose the webhook endpoint with ngrok:
   ```bash
   # Install ngrok: https://ngrok.com
   ngrok http 3001
   # Copy the https URL into .env:
   WEBHOOK_PUBLIC_URL=https://abc123.ngrok-free.app/webhook
   ```
4. Restart the listener — it will auto-register the webhook with Helius

---

## Pyth Oracle Feed IDs (Devnet)

The `.env.example` includes real devnet Pyth feed addresses for T-Bill proxies.
These are already filled in — no action needed for devnet testing.

For mainnet RWA-specific feeds, Pyth is adding them in Q2 2026.
Until then we use T-Bill feeds as proxies for yield signals.

---

## Jupiter CPI — Status

The Jupiter CPI module (`jupiter_cpi.rs`) is wired and compiles.
The actual swap execution needs:

1. The Jupiter v6 program ID (already in the code)
2. Route accounts from the Jupiter Quote + Swap API

The agent will fetch these in Week 3 when it has the full
Quote API → Swap API → CPI submission pipeline.

For the devnet demo, the rebalance instruction validates oracle data
and logs the swap intent — the Jupiter CPI fires when remaining_accounts
are provided by the agent.

---

## API Reference

### Helius Listener (`http://localhost:3001`)

| Endpoint | Method | Description |
|---|---|---|
| `/webhook` | POST | Helius posts events here |
| `/yields` | GET | Current yields for all RWA assets |
| `/yields/:asset` | GET | Single asset yield data |
| `/spreads` | GET | Yield spreads + rebalance opportunities |
| `/health` | GET | Liveness check |

### Example Response: `/yields`

```json
{
  "BUIDL": {
    "yieldBps": 482,
    "price": 1.00,
    "tvl": 500000000,
    "lastUpdateTs": 1713100000000,
    "txSignature": null,
    "confidence": 0
  },
  "ONDO": { ... }
}
```

### Example Response: `/spreads`

```json
{
  "spreads": {
    "BUIDL_ONDO": 28,
    "BUIDL_JPMF": 56
  },
  "threshold": 200,
  "rebalanceOpportunities": []
}
```
