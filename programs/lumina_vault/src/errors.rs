use anchor_lang::prelude::*;

#[error_code]
pub enum LuminaError {
    // ── Vault state errors ─────────────────────────────────────────────────
    #[msg("Vault is currently paused by the administrator")]
    VaultPaused,

    #[msg("Amount must be greater than zero")]
    ZeroAmount,

    #[msg("Arithmetic overflow detected")]
    MathOverflow,

    #[msg("Insufficient shares to withdraw")]
    InsufficientShares,

    // ── KYC / compliance errors ────────────────────────────────────────────
    #[msg("Wallet does not have a valid KYC record — complete verification first")]
    KYCNotVerified,

    #[msg("Wallet is on the OFAC sanctions list")]
    WalletSanctioned,

    #[msg("KYC passport has expired — re-verify with Quadrata or Civic")]
    KYCExpired,

    // ── Agent / rebalance errors ───────────────────────────────────────────
    #[msg("Caller is not the authorised agent authority")]
    UnauthorizedAgent,

    #[msg("Yield spread is below the minimum threshold for rebalancing")]
    SpreadTooNarrow,

    #[msg("Rebalance cooldown period has not elapsed yet")]
    CooldownNotElapsed,

    #[msg("Oracle confidence score is below the minimum required threshold")]
    OracleLowConfidence,

    #[msg("Invalid yield spread — target yield must be above current yield")]
    InvalidSpread,

    #[msg("Allocation would exceed the maximum single-asset cap")]
    AllocationCapExceeded,

    // ── Admin errors ───────────────────────────────────────────────────────
    #[msg("Caller is not the vault authority")]
    UnauthorizedAuthority,

    #[msg("Invalid fee basis points — must be between 0 and 1000 (max 10%)")]
    InvalidFeeBps,

    #[msg("Invalid strategy config parameter")]
    InvalidStrategyConfig,
}
