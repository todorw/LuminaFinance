use anchor_lang::prelude::*;
use anchor_spl::token_2022::Token2022;
use anchor_spl::token_interface::Mint;

use crate::errors::LuminaError;
use crate::events::VaultInitialized;
use crate::state::{StrategyConfig, VaultInitParams, VaultState};

pub fn handler(ctx: Context<InitializeVault>, params: VaultInitParams) -> Result<()> {
    // Validate fee bps (max 10% = 1000 bps)
    require!(
        params.strategy_config.min_rebalance_spread_bps <= 2000,
        LuminaError::InvalidStrategyConfig
    );

    let vault = &mut ctx.accounts.vault_state;
    let clock = Clock::get()?;

    vault.authority                    = ctx.accounts.authority.key();
    vault.agent_authority              = params.agent_authority;
    vault.performance_fee_bps          = 10; // 0.10% hardcoded at launch
    vault.fee_recipient                = params.fee_recipient;
    vault.total_shares                 = 0;
    vault.total_assets                 = 0;
    vault.total_assets_at_last_harvest = 0;
    vault.strategy_config              = params.strategy_config;
    vault.is_paused                    = false;
    vault.bump                         = ctx.bumps.vault_state;

    emit!(VaultInitialized {
        vault:           vault.key(),
        agent_authority: vault.agent_authority,
        fee_recipient:   vault.fee_recipient,
        timestamp:       clock.unix_timestamp,
    });

    msg!(
        "Lumina Vault initialized. Agent: {}  Fee recipient: {}",
        vault.agent_authority,
        vault.fee_recipient
    );

    Ok(())
}

// ─── Account validation ───────────────────────────────────────────────────────
#[derive(Accounts)]
pub struct InitializeVault<'info> {
    /// The protocol deployer — pays rent and becomes vault authority
    #[account(mut)]
    pub authority: Signer<'info>,

    /// The vault state PDA — owns nothing but is the source of truth
    #[account(
        init,
        payer  = authority,
        space  = VaultState::LEN,
        seeds  = [b"vault", authority.key().as_ref()],
        bump,
    )]
    pub vault_state: Account<'info, VaultState>,

    /// The RWA token mint (Token-2022 with Transfer Hook + Confidential Transfer)
    pub rwa_mint: InterfaceAccount<'info, Mint>,

    pub system_program:   Program<'info, System>,
    pub token_program:    Program<'info, Token2022>,
}
