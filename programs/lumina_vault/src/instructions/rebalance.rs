use anchor_lang::prelude::*;
use anchor_spl::token_2022::Token2022;
use anchor_spl::token_interface::{Mint, TokenAccount};

use crate::errors::LuminaError;
use crate::events::RebalanceTriggered;
use crate::state::{RebalanceParams, VaultState};

pub fn handler(ctx: Context<Rebalance>, params: RebalanceParams) -> Result<()> {
    let vault = &mut ctx.accounts.vault_state;
    let clock = Clock::get()?;

    // ── Authority check — only the registered TEE agent can rebalance ─────
    require!(
        ctx.accounts.agent_signer.key() == vault.agent_authority,
        LuminaError::UnauthorizedAgent
    );

    require!(!vault.is_paused, LuminaError::VaultPaused);

    // ── Oracle confidence gate ────────────────────────────────────────────
    require!(
        params.oracle_confidence >= vault.strategy_config.min_oracle_confidence,
        LuminaError::OracleLowConfidence
    );

    // ── Cooldown check ────────────────────────────────────────────────────
    let elapsed = clock
        .unix_timestamp
        .checked_sub(vault.strategy_config.last_rebalance_ts)
        .unwrap_or(i64::MAX);

    require!(
        elapsed >= vault.strategy_config.rebalance_cooldown_secs,
        LuminaError::CooldownNotElapsed
    );

    // ── Yield spread check ────────────────────────────────────────────────
    let spread = params
        .target_yield_bps
        .checked_sub(params.current_yield_bps)
        .ok_or(LuminaError::InvalidSpread)?;

    require!(
        spread >= vault.strategy_config.min_rebalance_spread_bps,
        LuminaError::SpreadTooNarrow
    );

    // ── Execute swap via Jupiter CPI ──────────────────────────────────────
    // NOTE: In production this CPI calls Jupiter Aggregator v7.
    // During devnet testing we emit the event and update state to validate
    // the agent authority flow. Jupiter CPI is wired in Week 2.
    msg!(
        "Rebalance authorised: {} → {} | amount={} | spread={}bps | agent={}",
        params.from_asset,
        params.to_asset,
        params.amount,
        spread,
        ctx.accounts.agent_signer.key(),
    );

    // ── Update state ───────────────────────────────────────────────────────
    vault.strategy_config.last_rebalance_ts = clock.unix_timestamp;

    emit!(RebalanceTriggered {
        from_asset:       params.from_asset,
        to_asset:         params.to_asset,
        amount_in:        params.amount,
        amount_out:       params.min_amount_out, // actual out filled in after CPI
        yield_spread_bps: spread,
        agent:            ctx.accounts.agent_signer.key(),
        timestamp:        clock.unix_timestamp,
    });

    Ok(())
}

#[derive(Accounts)]
pub struct Rebalance<'info> {
    /// The TEE agent wallet — must match vault_state.agent_authority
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

    pub token_program: Program<'info, Token2022>,
}
