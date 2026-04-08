use anchor_lang::prelude::*;
use anchor_spl::token_2022::Token2022;
use anchor_spl::token_interface::{Mint, TokenAccount};

use crate::events::FeesHarvested;
use crate::state::VaultState;
use crate::errors::LuminaError;

pub fn handler(ctx: Context<HarvestFees>) -> Result<()> {
    let vault = &mut ctx.accounts.vault_state;
    let clock = Clock::get()?;

    // Current assets = vault token account balance (ground truth)
    let current_assets = ctx.accounts.vault_token_account.amount;

    // Yield generated since last harvest
    let yield_generated = current_assets
        .saturating_sub(vault.total_assets_at_last_harvest);

    if yield_generated == 0 {
        msg!("No yield to harvest since last checkpoint");
        return Ok(());
    }

    // Performance fee: 0.10% of yield generated
    let fee: u64 = (yield_generated as u128)
        .checked_mul(vault.performance_fee_bps as u128)
        .ok_or(LuminaError::MathOverflow)?
        .checked_div(10_000)
        .ok_or(LuminaError::MathOverflow)? as u64;

    if fee == 0 {
        msg!("Fee rounds to zero — skipping transfer");
        vault.total_assets_at_last_harvest = current_assets;
        return Ok(());
    }

    // Transfer fee from vault → treasury (PDA signs)
    let authority_key = vault.authority;
    let bump = vault.bump;
    let signer_seeds: &[&[&[u8]]] = &[&[
        b"vault",
        authority_key.as_ref(),
        &[bump],
    ]];

    anchor_spl::token_2022::transfer_checked(
        CpiContext::new_with_signer(
            ctx.accounts.token_program.to_account_info(),
            anchor_spl::token_2022::TransferChecked {
                from:      ctx.accounts.vault_token_account.to_account_info(),
                mint:      ctx.accounts.rwa_mint.to_account_info(),
                to:        ctx.accounts.treasury_token_account.to_account_info(),
                authority: ctx.accounts.vault_state.to_account_info(),
            },
            signer_seeds,
        ),
        fee,
        ctx.accounts.rwa_mint.decimals,
    )?;

    vault.total_assets = vault
        .total_assets
        .checked_sub(fee)
        .ok_or(LuminaError::MathOverflow)?;

    vault.total_assets_at_last_harvest = vault.total_assets;

    emit!(FeesHarvested {
        yield_generated,
        fee_collected: fee,
        treasury:      vault.fee_recipient,
        timestamp:     clock.unix_timestamp,
    });

    msg!("Fees harvested: {} tokens ({}bps of {} yield)", fee, vault.performance_fee_bps, yield_generated);
    Ok(())
}

#[derive(Accounts)]
pub struct HarvestFees<'info> {
    /// Permissionless — anyone can trigger a harvest
    pub caller: Signer<'info>,

    #[account(
        mut,
        seeds = [b"vault", vault_state.authority.as_ref()],
        bump  = vault_state.bump,
    )]
    pub vault_state: Account<'info, VaultState>,

    pub rwa_mint: InterfaceAccount<'info, Mint>,

    #[account(
        mut,
        associated_token::mint          = rwa_mint,
        associated_token::authority     = vault_state,
        associated_token::token_program = token_program,
    )]
    pub vault_token_account: InterfaceAccount<'info, TokenAccount>,

    /// Protocol treasury — receives performance fees
    #[account(
        mut,
        associated_token::mint          = rwa_mint,
        associated_token::authority     = vault_state.fee_recipient,
        associated_token::token_program = token_program,
        constraint = treasury_token_account.owner == vault_state.fee_recipient
            @ LuminaError::UnauthorizedAuthority,
    )]
    pub treasury_token_account: InterfaceAccount<'info, TokenAccount>,

    pub token_program: Program<'info, Token2022>,
}
