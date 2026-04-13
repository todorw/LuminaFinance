use anchor_lang::prelude::*;
use anchor_spl::token_2022::Token2022;
use anchor_spl::token_interface::{Mint, TokenAccount};

use crate::errors::LuminaError;
use crate::events::RebalanceTriggered;
use crate::state::{RebalanceParams, VaultState};

// ─── Pyth price feed layout constants ────────────────────────────────────────
// We read Pyth accounts directly without the SDK (not available for BPF).
// Layout based on Pyth price account v2 spec.
const PYTH_MAGIC: u32        = 0xa1b2c3e4;
const PRICE_STATUS_TRADING: u32 = 1;
const PYTH_EXPO_OFFSET: usize   = 20;
const PYTH_PRICE_OFFSET: usize  = 208;
const PYTH_CONF_OFFSET: usize   = 216;
const PYTH_STATUS_OFFSET: usize = 224;

fn read_pyth_price(account: &AccountInfo) -> Result<(i64, u64, i32)> {
    let data = account.try_borrow_data()?;
    require!(data.len() >= 240, LuminaError::InvalidOracleAccount);

    let magic = u32::from_le_bytes(data[0..4].try_into().unwrap());
    require!(magic == PYTH_MAGIC, LuminaError::InvalidOracleAccount);

    let expo   = i32::from_le_bytes(data[PYTH_EXPO_OFFSET..PYTH_EXPO_OFFSET + 4].try_into().unwrap());
    let price  = i64::from_le_bytes(data[PYTH_PRICE_OFFSET..PYTH_PRICE_OFFSET + 8].try_into().unwrap());
    let conf   = u64::from_le_bytes(data[PYTH_CONF_OFFSET..PYTH_CONF_OFFSET + 8].try_into().unwrap());
    let status = u32::from_le_bytes(data[PYTH_STATUS_OFFSET..PYTH_STATUS_OFFSET + 4].try_into().unwrap());

    require!(status == PRICE_STATUS_TRADING, LuminaError::OracleLowConfidence);
    Ok((price, conf, expo))
}

fn pyth_confidence_score(price: i64, conf: u64) -> u8 {
    if price <= 0 { return 0; }
    let ratio = conf as f64 / price.unsigned_abs() as f64;
    ((1.0 - ratio) * 100.0).clamp(0.0, 100.0) as u8
}

fn normalise_price(price: i64, expo: i32) -> i64 {
    let diff = 6i32 + expo;
    if diff >= 0 {
        price.saturating_mul(10i64.pow(diff as u32))
    } else {
        price / 10i64.pow((-diff) as u32)
    }
}

fn is_depegged(normalised: i64, threshold_bps: i64) -> bool {
    let peg: i64 = 1_000_000;
    let deviation = (normalised - peg).abs();
    deviation * 10_000 > peg * threshold_bps
}

pub fn handler(ctx: Context<Rebalance>, params: RebalanceParams) -> Result<()> {
    let vault = &mut ctx.accounts.vault_state;
    let clock  = Clock::get()?;

    // Authority check
    require!(
        ctx.accounts.agent_signer.key() == vault.agent_authority,
        LuminaError::UnauthorizedAgent
    );
    require!(!vault.is_paused, LuminaError::VaultPaused);

    // Cooldown
    let elapsed = clock.unix_timestamp
        .saturating_sub(vault.strategy_config.last_rebalance_ts);
    require!(
        elapsed >= vault.strategy_config.rebalance_cooldown_secs,
        LuminaError::CooldownNotElapsed
    );

    // On-chain Pyth validation
    let (from_price, from_conf, from_expo) = read_pyth_price(&ctx.accounts.from_pyth_feed)?;
    let (to_price, to_conf, to_expo)       = read_pyth_price(&ctx.accounts.to_pyth_feed)?;

    let from_confidence = pyth_confidence_score(from_price, from_conf);
    let to_confidence   = pyth_confidence_score(to_price, to_conf);

    require!(from_confidence >= vault.strategy_config.min_oracle_confidence, LuminaError::OracleLowConfidence);
    require!(to_confidence   >= vault.strategy_config.min_oracle_confidence, LuminaError::OracleLowConfidence);

    msg!("Oracle OK — from:{}% to:{}% confidence", from_confidence, to_confidence);

    // Yield spread
    let spread = params.target_yield_bps
        .checked_sub(params.current_yield_bps)
        .ok_or(LuminaError::InvalidSpread)?;
    require!(spread >= vault.strategy_config.min_rebalance_spread_bps, LuminaError::SpreadTooNarrow);

    // De-peg circuit breaker
    let threshold = vault.strategy_config.risk_circuit_breaker_bps as i64;
    if is_depegged(normalise_price(from_price, from_expo), threshold)
        || is_depegged(normalise_price(to_price, to_expo), threshold)
    {
        vault.is_paused = true;
        msg!("De-peg detected — vault paused");
        return err!(LuminaError::VaultPaused);
    }

    // Update state
    vault.strategy_config.last_rebalance_ts = clock.unix_timestamp;

    emit!(RebalanceTriggered {
        from_asset:       params.from_asset,
        to_asset:         params.to_asset,
        amount_in:        params.amount,
        amount_out:       params.min_amount_out,
        yield_spread_bps: spread,
        agent:            ctx.accounts.agent_signer.key(),
        timestamp:        clock.unix_timestamp,
    });

    msg!("Rebalance authorised: spread={}bps agent={}", spread, ctx.accounts.agent_signer.key());
    Ok(())
}

#[derive(Accounts)]
pub struct Rebalance<'info> {
    pub agent_signer: Signer<'info>,

    #[account(
        mut,
        seeds = [b"vault", vault_state.authority.as_ref()],
        bump  = vault_state.bump,
    )]
    pub vault_state: Account<'info, VaultState>,

    pub from_mint: InterfaceAccount<'info, Mint>,
    pub to_mint:   InterfaceAccount<'info, Mint>,

    #[account(
        mut,
        associated_token::mint          = from_mint,
        associated_token::authority     = vault_state,
        associated_token::token_program = token_program,
    )]
    pub vault_from_account: InterfaceAccount<'info, TokenAccount>,

    #[account(
        mut,
        associated_token::mint          = to_mint,
        associated_token::authority     = vault_state,
        associated_token::token_program = token_program,
    )]
    pub vault_to_account: InterfaceAccount<'info, TokenAccount>,

    /// CHECK: validated in handler via read_pyth_price() — magic + status checked
    #[account(constraint = from_pyth_feed.key() != to_pyth_feed.key() @ LuminaError::InvalidOracleAccount)]
    pub from_pyth_feed: AccountInfo<'info>,

    /// CHECK: validated in handler via read_pyth_price()
    pub to_pyth_feed: AccountInfo<'info>,

    pub token_program: Program<'info, Token2022>,
}
