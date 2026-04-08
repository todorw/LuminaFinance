use anchor_lang::prelude::*;
use anchor_spl::token_2022::Token2022;
use anchor_spl::token_interface::{Mint, TokenAccount};
use anchor_spl::token::Token;

use crate::errors::LuminaError;
use crate::events::Withdrawn;
use crate::state::VaultState;

pub fn handler(ctx: Context<Withdraw>, shares: u64) -> Result<()> {
    let vault = &mut ctx.accounts.vault_state;
    let clock = Clock::get()?;

    // ── Pre-flight checks ──────────────────────────────────────────────────
    require!(!vault.is_paused, LuminaError::VaultPaused);
    require!(shares > 0, LuminaError::ZeroAmount);
    require!(
        ctx.accounts.user_lp_account.amount >= shares,
        LuminaError::InsufficientShares
    );

    // ── Redeem calculation ────────────────────────────────────────────────
    // assets_out = shares * total_assets / total_shares
    let assets_out: u64 = (shares as u128)
        .checked_mul(vault.total_assets as u128)
        .ok_or(LuminaError::MathOverflow)?
        .checked_div(vault.total_shares as u128)
        .ok_or(LuminaError::MathOverflow)? as u64;

    require!(assets_out > 0, LuminaError::ZeroAmount);

    // ── Burn LP shares ─────────────────────────────────────────────────────
    anchor_spl::token::burn(
        CpiContext::new(
            ctx.accounts.lp_token_program.to_account_info(),
            anchor_spl::token::Burn {
                mint:      ctx.accounts.lp_mint.to_account_info(),
                from:      ctx.accounts.user_lp_account.to_account_info(),
                authority: ctx.accounts.user.to_account_info(),
            },
        ),
        shares,
    )?;

    // ── Transfer RWA tokens: vault → user ─────────────────────────────────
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
                to:        ctx.accounts.user_token_account.to_account_info(),
                authority: ctx.accounts.vault_state.to_account_info(),
            },
            signer_seeds,
        ),
        assets_out,
        ctx.accounts.rwa_mint.decimals,
    )?;

    // ── Update vault state ─────────────────────────────────────────────────
    vault.total_assets = vault
        .total_assets
        .checked_sub(assets_out)
        .ok_or(LuminaError::MathOverflow)?;

    vault.total_shares = vault
        .total_shares
        .checked_sub(shares)
        .ok_or(LuminaError::MathOverflow)?;

    emit!(Withdrawn {
        user:               ctx.accounts.user.key(),
        shares_burned:      shares,
        amount_returned:    assets_out,
        vault_total_assets: vault.total_assets,
        vault_total_shares: vault.total_shares,
        timestamp:          clock.unix_timestamp,
    });

    msg!("Withdrawal: {} LP shares → {} tokens", shares, assets_out);
    Ok(())
}

#[derive(Accounts)]
pub struct Withdraw<'info> {
    #[account(mut)]
    pub user: Signer<'info>,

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
        associated_token::authority     = user,
        associated_token::token_program = token_program,
    )]
    pub user_token_account: InterfaceAccount<'info, TokenAccount>,

    #[account(
        mut,
        associated_token::mint          = rwa_mint,
        associated_token::authority     = vault_state,
        associated_token::token_program = token_program,
    )]
    pub vault_token_account: InterfaceAccount<'info, TokenAccount>,

    #[account(
        mut,
        seeds  = [b"lp-mint", vault_state.key().as_ref()],
        bump,
    )]
    pub lp_mint: Account<'info, anchor_spl::token::Mint>,

    #[account(
        mut,
        associated_token::mint      = lp_mint,
        associated_token::authority = user,
    )]
    pub user_lp_account: Account<'info, anchor_spl::token::TokenAccount>,

    pub token_program:    Program<'info, Token2022>,
    pub lp_token_program: Program<'info, Token>,
    pub system_program:   Program<'info, System>,
    pub associated_token_program: Program<'info, anchor_spl::associated_token::AssociatedToken>,
}
