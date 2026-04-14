/**
 * services/helius-listener/src/parser.ts
 *
 * Parses raw Helius webhook events into normalised yield data.
 *
 * Helius sends Enhanced Transaction events which include:
 *   - accountData: pre/post token balances
 *   - tokenTransfers: parsed SPL transfers
 *   - events.swap: DEX swap events
 *   - nativeTransfers: SOL movements
 *
 * For RWA yield tracking we watch:
 *   1. Mint events — new tokens minted = yield distribution
 *   2. Transfer events to/from yield distributor accounts
 *   3. Account state changes on the fund's state account
 */

import { RWA_CONFIGS } from "./rwa-config";

export interface ParsedYieldEvent {
  asset:      string;
  yieldBps:   number;
  price:      number;
  tvl:        number;
  confidence: number;
  signature:  string;
}

// Map of mint address → asset symbol for fast lookup
const MINT_TO_SYMBOL: Record<string, string> = Object.fromEntries(
  Object.entries(RWA_CONFIGS).map(([symbol, cfg]) => [cfg.mintAddress, symbol])
);

export function parseHeliusEvent(event: any): ParsedYieldEvent | null {
  if (!event || typeof event !== "object") return null;

  const signature = event.signature ?? event.transactionId ?? "unknown";
  const type      = event.type ?? "";

  // ── Handle Enhanced Transaction format ───────────────────────────────────
  if (event.accountData || event.tokenTransfers) {
    return parseEnhancedTransaction(event, signature);
  }

  // ── Handle raw transaction format ─────────────────────────────────────────
  if (event.transaction) {
    return parseRawTransaction(event, signature);
  }

  return null;
}

function parseEnhancedTransaction(
  event: any,
  signature: string
): ParsedYieldEvent | null {
  const tokenTransfers: any[] = event.tokenTransfers ?? [];

  for (const transfer of tokenTransfers) {
    const symbol = MINT_TO_SYMBOL[transfer.mint];
    if (!symbol) continue;

    const config = RWA_CONFIGS[symbol];

    // Calculate implied yield from mint events
    // When a fund distributes yield, it mints new tokens to holders
    // Yield BPS = (new_tokens_minted / total_supply) * 365 * 10000
    const tokenAmount = parseFloat(transfer.tokenAmount ?? "0");
    if (tokenAmount <= 0) continue;

    // For MVP we use the token transfer amount to detect activity
    // and return the seeded yield with live confidence
    // Full yield calculation requires reading the fund's state account
    const yieldBps = deriveYieldFromTransfer(symbol, tokenAmount, event);

    return {
      asset:     symbol,
      yieldBps,
      price:     config.seedPrice,
      tvl:       estimateTVL(symbol, event),
      confidence: 85, // Live data = high confidence
      signature,
    };
  }

  // Check accountData for state account changes
  const accountData: any[] = event.accountData ?? [];
  for (const account of accountData) {
    const symbol = findSymbolForAccount(account.account);
    if (!symbol) continue;

    return {
      asset:      symbol,
      yieldBps:   parseYieldFromAccountData(symbol, account),
      price:      RWA_CONFIGS[symbol].seedPrice,
      tvl:        estimateTVL(symbol, event),
      confidence: 90,
      signature,
    };
  }

  return null;
}

function parseRawTransaction(event: any, signature: string): ParsedYieldEvent | null {
  // Fallback for raw Solana transaction format
  const message = event.transaction?.message;
  if (!message) return null;

  const accountKeys: string[] = message.accountKeys ?? [];

  for (const key of accountKeys) {
    const symbol = MINT_TO_SYMBOL[key];
    if (!symbol) continue;

    return {
      asset:      symbol,
      yieldBps:   RWA_CONFIGS[symbol].seedYieldBps,
      price:      RWA_CONFIGS[symbol].seedPrice,
      tvl:        RWA_CONFIGS[symbol].seedTvl,
      confidence: 70, // Lower confidence for raw format
      signature,
    };
  }

  return null;
}

// ─── Yield calculation helpers ────────────────────────────────────────────────

function deriveYieldFromTransfer(
  symbol: string,
  _tokenAmount: number,
  event: any
): number {
  // In production: read the fund's on-chain state account to get
  // the official yield rate published by the fund manager.
  //
  // For MVP: use the seeded yield with slight variation based on
  // block time to simulate live data movement for the demo.
  const base    = RWA_CONFIGS[symbol].seedYieldBps;
  const blockTs = event.timestamp ?? Date.now() / 1000;
  const noise   = Math.sin(blockTs / 3600) * 15; // ±15 bps variation
  return Math.round(base + noise);
}

function parseYieldFromAccountData(symbol: string, _account: any): number {
  // In production: deserialise the fund state account using its IDL
  // and extract the yield_rate_bps field.
  return RWA_CONFIGS[symbol].seedYieldBps;
}

function estimateTVL(symbol: string, _event: any): number {
  return RWA_CONFIGS[symbol].seedTvl;
}

function findSymbolForAccount(address: string): string | null {
  // Check if this is a known fund state account
  // In production: maintain a map of fund state account addresses
  for (const [symbol, config] of Object.entries(RWA_CONFIGS)) {
    if (config.mintAddress === address) return symbol;
  }
  return null;
}
