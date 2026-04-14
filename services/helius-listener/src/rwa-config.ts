/**
 * services/helius-listener/src/rwa-config.ts
 *
 * Configuration for each tracked RWA asset.
 * Replace mint addresses with real ones after devnet deployment.
 */

export interface RWAConfig {
  name:          string;
  symbol:        string;
  mintAddress:   string;   // Token-2022 mint on Solana
  issuer:        string;
  assetType:     "tbill" | "credit" | "mmf";
  seedYieldBps:  number;   // Starting yield until live data arrives
  seedPrice:     number;   // USD price seed
  seedTvl:       number;   // TVL seed in USD
  pythFeedId:    string;   // Pyth price feed ID (fill in after setup)
  decimals:      number;
}

export const RWA_CONFIGS: Record<string, RWAConfig> = {
  BUIDL: {
    name:         "BlackRock USD Institutional Digital Liquidity Fund",
    symbol:       "BUIDL",
    mintAddress:  process.env.BUIDL_MINT ?? "BUIDLxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
    issuer:       "BlackRock",
    assetType:    "mmf",
    seedYieldBps: 482,   // 4.82% APY seed
    seedPrice:    1.00,
    seedTvl:      500_000_000,
    pythFeedId:   process.env.BUIDL_PYTH_FEED ?? "",
    decimals:     6,
  },

  ONDO: {
    name:         "Ondo Short-Term US Government Bond Fund",
    symbol:       "ONDO",
    mintAddress:  process.env.ONDO_MINT ?? "ONDOxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
    issuer:       "Ondo Finance",
    assetType:    "tbill",
    seedYieldBps: 510,   // 5.10% APY seed
    seedPrice:    1.00,
    seedTvl:      200_000_000,
    pythFeedId:   process.env.ONDO_PYTH_FEED ?? "",
    decimals:     6,
  },

  WTSYX: {
    name:         "WisdomTree Short-Term Treasury Digital Fund",
    symbol:       "WTSYX",
    mintAddress:  process.env.WTSYX_MINT ?? "WTSYXxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
    issuer:       "WisdomTree",
    assetType:    "tbill",
    seedYieldBps: 474,   // 4.74% APY seed
    seedPrice:    1.00,
    seedTvl:      75_000_000,
    pythFeedId:   process.env.WTSYX_PYTH_FEED ?? "",
    decimals:     6,
  },

  JPMF: {
    name:         "J.P. Morgan Tokenized Collateral Network",
    symbol:       "JPMF",
    mintAddress:  process.env.JPMF_MINT ?? "JPMFxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
    issuer:       "J.P. Morgan",
    assetType:    "credit",
    seedYieldBps: 538,   // 5.38% APY seed
    seedPrice:    1.00,
    seedTvl:      150_000_000,
    pythFeedId:   process.env.JPMF_PYTH_FEED ?? "",
    decimals:     6,
  },
};

// Ordered list for display / comparison
export const RWA_SYMBOLS = Object.keys(RWA_CONFIGS);

// Minimum confidence score (0–100) to treat data as actionable
export const MIN_CONFIDENCE = 80;

// Rebalance trigger threshold
export const REBALANCE_SPREAD_BPS = 200; // 2%
