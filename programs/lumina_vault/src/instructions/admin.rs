use anchor_lang::prelude::*;

use crate::errors::LuminaError;
use crate::events::{AgentAuthorityUpdated, VaultPausedEvent};
use crate::state::{StrategyConfig, VaultState};

// ─── set_paused ───────────────────────────────────────────────────────────────
pub fn set_paused_handler(ctx: Context<SetPaused>, paused: bool) -> Result<()> {
    let vault = &mut ctx.accounts.vault_state;
    vault.is_paused = paused;

    emit!(VaultPausedEvent {
        paused,
        authority: ctx.accounts.authority.key(),
        timestamp: Clock::get()?.unix_timestamp,
    });

    msg!("Vault is now: {}", if paused { "PAUSED" } else { "ACTIVE" });
    Ok(())
}

#[derive(Accounts)]
pub struct SetPaused<'info> {
    #[account(
        constraint = authority.key() == vault_state.authority
            @ LuminaError::UnauthorizedAuthority
    )]
    pub authority: Signer<'info>,

    #[account(
        mut,
        seeds = [b"vault", authority.key().as_ref()],
        bump  = vault_state.bump,
    )]
    pub vault_state: Account<'info, VaultState>,
}

// ─── update_agent_authority ───────────────────────────────────────────────────
pub fn update_agent_handler(
    ctx: Context<UpdateAgentAuthority>,
    new_agent: Pubkey,
) -> Result<()> {
    let vault = &mut ctx.accounts.vault_state;
    let old_agent = vault.agent_authority;

    vault.agent_authority = new_agent;

    emit!(AgentAuthorityUpdated {
        old_agent,
        new_agent,
        authority: ctx.accounts.authority.key(),
        timestamp: Clock::get()?.unix_timestamp,
    });

    msg!("Agent authority rotated: {} → {}", old_agent, new_agent);
    Ok(())
}

#[derive(Accounts)]
pub struct UpdateAgentAuthority<'info> {
    #[account(
        constraint = authority.key() == vault_state.authority
            @ LuminaError::UnauthorizedAuthority
    )]
    pub authority: Signer<'info>,

    #[account(
        mut,
        seeds = [b"vault", authority.key().as_ref()],
        bump  = vault_state.bump,
    )]
    pub vault_state: Account<'info, VaultState>,
}

// ─── update_strategy_config ───────────────────────────────────────────────────
pub fn update_config_handler(
    ctx: Context<UpdateStrategyConfig>,
    config: StrategyConfig,
) -> Result<()> {
    require!(
        config.min_rebalance_spread_bps <= 5000,
        LuminaError::InvalidStrategyConfig
    );
    require!(
        config.max_single_allocation_bps <= 10000,
        LuminaError::InvalidStrategyConfig
    );
    require!(
        config.rebalance_cooldown_secs >= 60,
        LuminaError::InvalidStrategyConfig
    );

    let vault = &mut ctx.accounts.vault_state;
    // Preserve the last_rebalance_ts — don't let governance reset it
    let last_ts = vault.strategy_config.last_rebalance_ts;
    vault.strategy_config = config;
    vault.strategy_config.last_rebalance_ts = last_ts;

    msg!("Strategy config updated");
    Ok(())
}

#[derive(Accounts)]
pub struct UpdateStrategyConfig<'info> {
    #[account(
        constraint = authority.key() == vault_state.authority
            @ LuminaError::UnauthorizedAuthority
    )]
    pub authority: Signer<'info>,

    #[account(
        mut,
        seeds = [b"vault", authority.key().as_ref()],
        bump  = vault_state.bump,
    )]
    pub vault_state: Account<'info, VaultState>,
}
