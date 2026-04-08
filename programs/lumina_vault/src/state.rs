use anchor_lang::prelude::*;

// ─────────────────────────────────────────────────────────────────────────────
// VaultState  —  the canonical on-chain state for a Lumina Strategy Vault
// PDA seeds: ["vault", authority]
// ─────────────────────────────────────────────────────────────────────────────
#[account]
#[derive(Default)]
pub struct VaultState {
    /// Protocol authority — can pause vault, rotate agent, update config
    pub authority: Pubkey,                      // 32

    /// TEE wallet or Olas multisig that is authorised to call rebalance()
    pub agent_authority: Pubkey,                // 32

    /// Performance fee in basis points. 10 = 0.10%
    pub performance_fee_bps: u16,               // 2

    /// Where performance fees are sent
    pub fee_recipient: Pubkey,                  // 32

    /// Total outstanding LP shares
    pub total_shares: u64,                      // 8

    /// Total RWA tokens under management (updated on deposit/withdraw/rebalance)
    pub total_assets: u64,                      // 8

    /// Snapshot of total_assets taken at last fee harvest
    pub total_assets_at_last_harvest: u64,      // 8

    /// Strategy parameters controlled by governance
    pub strategy_config: StrategyConfig,        // 24

    /// Emergency circuit breaker
    pub is_paused: bool,                        // 1

    /// PDA bump
    pub bump: u8,                               // 1
    // ─── Total ≈ 148 bytes ───────────────────────────────────────────────────
}

impl VaultState {
    pub const LEN: usize = 8   // discriminator
        + 32   // authority
        + 32   // agent_authority
        + 2    // performance_fee_bps
        + 32   // fee_recipient
        + 8    // total_shares
        + 8    // total_assets
        + 8    // total_assets_at_last_harvest
        + StrategyConfig::LEN
        + 1    // is_paused
        + 1    // bump
        + 64;  // padding for future fields
}

// ─────────────────────────────────────────────────────────────────────────────
// StrategyConfig  —  tunable parameters for the autonomous agent
// ─────────────────────────────────────────────────────────────────────────────
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Default)]
pub struct StrategyConfig {
    /// Minimum yield spread (bps) required before agent rebalances.
    /// Default: 200 (2.00%)
    pub min_rebalance_spread_bps: u16,          // 2

    /// Max % of vault that can be allocated to a single asset.
    /// Default: 8000 (80%)
    pub max_single_allocation_bps: u16,         // 2

    /// Minimum seconds between rebalance calls (anti-spam).
    /// Default: 3600 (1 hour)
    pub rebalance_cooldown_secs: i64,           // 8

    /// De-peg threshold. If an asset depegs by this many bps, vault pauses.
    /// Default: 50 (0.5%)
    pub risk_circuit_breaker_bps: u16,          // 2

    /// Unix timestamp of last successful rebalance
    pub last_rebalance_ts: i64,                 // 8

    /// Minimum oracle confidence score (0–100) required to act on data
    pub min_oracle_confidence: u8,              // 1

    /// Reserved for future fields (avoids account reallocation)
    pub _padding: [u8; 1],                      // 1
    // ─── Total: 24 bytes ─────────────────────────────────────────────────────
}

impl StrategyConfig {
    pub const LEN: usize = 2 + 2 + 8 + 2 + 8 + 1 + 1;

    pub fn default_config() -> Self {
        Self {
            min_rebalance_spread_bps:  200,
            max_single_allocation_bps: 8000,
            rebalance_cooldown_secs:   3600,
            risk_circuit_breaker_bps:  50,
            last_rebalance_ts:         0,
            min_oracle_confidence:     80,
            _padding:                  [0u8; 1],
        }
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// Instruction parameter types
// ─────────────────────────────────────────────────────────────────────────────
#[derive(AnchorSerialize, AnchorDeserialize)]
pub struct VaultInitParams {
    /// The TEE wallet pubkey (set this to your Marlin/Phala TEE address)
    pub agent_authority: Pubkey,
    /// Treasury wallet that receives performance fees
    pub fee_recipient: Pubkey,
    /// Strategy config; pass StrategyConfig::default_config() for sane defaults
    pub strategy_config: StrategyConfig,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct RebalanceParams {
    /// Token mint being sold
    pub from_asset: Pubkey,
    /// Token mint being bought
    pub to_asset: Pubkey,
    /// Amount of from_asset to swap (native units)
    pub amount: u64,
    /// Minimum out amount — protects against excessive slippage
    pub min_amount_out: u64,
    /// Current annualised yield of from_asset in bps (from oracle)
    pub current_yield_bps: u16,
    /// Expected annualised yield of to_asset in bps (from oracle)
    pub target_yield_bps: u16,
    /// Oracle confidence score for the data (0–100)
    pub oracle_confidence: u8,
}
