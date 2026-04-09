/**
 * lib/format.ts — display formatting helpers
 */

const USD_FORMATTER = new Intl.NumberFormat("en-US", {
  style:                 "currency",
  currency:              "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const COMPACT_USD = new Intl.NumberFormat("en-US", {
  style:                 "currency",
  currency:              "USD",
  notation:              "compact",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Format raw token amount (6 decimals) as USD string */
export function formatUSD(raw: bigint, compact = false): string {
  const dollars = Number(raw) / 1_000_000;
  return compact ? COMPACT_USD.format(dollars) : USD_FORMATTER.format(dollars);
}

/** Format raw LP share amount (6 decimals) */
export function formatShares(raw: bigint): string {
  const shares = Number(raw) / 1_000_000;
  return shares.toLocaleString("en-US", {
    minimumFractionDigits: 4,
    maximumFractionDigits: 4,
  });
}

/** Format basis points as percentage string: 482 → "4.82%" */
export function formatBps(bps: number): string {
  return `${(bps / 100).toFixed(2)}%`;
}

/** Shorten a Solana pubkey for display: "LMNA...xxxx" */
export function shortenAddress(address: string, chars = 4): string {
  return `${address.slice(0, chars)}...${address.slice(-chars)}`;
}

/** Format a Unix timestamp as a readable date */
export function formatTimestamp(ts: number): string {
  return new Date(ts * 1000).toLocaleString("en-US", {
    month:  "short",
    day:    "numeric",
    hour:   "2-digit",
    minute: "2-digit",
  });
}
