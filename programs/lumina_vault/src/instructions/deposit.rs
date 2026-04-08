use anchor_lang::prelude::*;
use anchor_spl::token_2022::Token2022;
use anchor_spl::token_interface::{Mint, TokenAccount};
use anchor_spl::token::Token;

use crate::errors::LuminaError;
use crate::events::Deposited;
use crate::state::VaultState;

// Import KYC record from the hook program (CPI-compatible type)
use lumina_kyc_hook::state::KYCRecord;

pub fn handler(ctx: Context<Deposit>, amount: u64) -> Result<()> {
    let vault = &mut ctx.accounts.vault_state;
    let clock = Clock::get()?;

    // ── Pre-flight checks ──────────────────────────────────────────────────
    require!(!vault.is_paused, LuminaError::VaultPaused);
    require!(amount > 0, LuminaError::ZeroAmount);

    // Verify KYC record (Transfer Hook also enforces this at the token layer,
    // but we double-check here for a clearer error message to the frontend)
    let kyc = &ctx.accounts.user_kyc_record;
    require!(kyc.is_verified, LuminaError::KYCNotVerified);
    require!(!kyc.is_sanctioned, LuminaError::WalletSanctioned);
    require!(kyc.expiry > clock.unix_timestamp, LuminaError::KYCExpired);

    // ── Share calculation (ERC-4626 style) ────────────────────────────────
    // First deposit: shares = amount (1:1 initialisation)
    // Subsequent:    shares = amount * total_shares / total_assets
    let shares_to_mint: u64 = if vault.total_shares == 0 || vault.total_assets == 0 {
        amount
    } else {
        (amount as u128)
            .checked_mul(vault.total_shares as u128)
            .ok_or(LuminaError::MathOverflow)?
            .checked_div(vault.total_assets as u128)
            .ok_or(LuminaError::MathOverflow)? as u64
    };

    require!(shares_to_mint > 0, LuminaError::ZeroAmount);

    // ── Transfer RWA tokens: user → vault token account ───────────────────
    // Token-2022 transfer_checked — fires the KYC Transfer Hook automatically
    anchor_spl::token_2022::transfer_checked(
        CpiContext::new(
            ctx.accounts.token_program.to_account_info(),
            anchor_spl::token_2022::TransferChecked {
                from:      ctx.accounts.user_token_account.to_account_info(),
                mint:      ctx.accounts.rwa_mint.to_account_info(),
                to:        ctx.accounts.vault_token_account.to_account_info(),
                authority: ctx.accounts.user.to_account_info(),
            },
        ),
        amount,
        ctx.accounts.rwa_mint.decimals,
    )?;

    // ── Mint LP shares to user ────────────────────────────────────────────
    let authority_key = vault.authority;
    let bump = vault.bump;
    let signer_seeds: &[&[&[u8]]] = &[&[
        b"vault",
        authority_key.as_ref(),
        &[bump],
    ]];

    anchor_spl::token::mint_to(
        CpiContext::new_with_signer(
            ctx.accounts.lp_token_program.to_account_info(),
            anchor_spl::token::MintTo {
                mint:      ctx.accounts.lp_mint.to_account_info(),
                to:        ctx.accounts.user_lp_account.to_account_info(),
                authority: ctx.accounts.vault_state.to_account_info(),
            },
            signer_seeds,
        ),
        shares_to_mint,
    )?;

    // ── Update vault state ─────────────────────────────────────────────────
    vault.total_assets = vault
        .total_assets
        .checked_add(amount)
        .ok_or(LuminaError::MathOverflow)?;

    vault.total_shares = vault
        .total_shares
        .checked_add(shares_to_mint)
        .ok_or(LuminaError::MathOverflow)?;

    emit!(Deposited {
        user:               ctx.accounts.user.key(),
        amount,
        shares_minted:      shares_to_mint,
        vault_total_assets: vault.total_assets,
        vault_total_shares: vault.total_shares,
        timestamp:          clock.unix_timestamp,
    });

    msg!("Deposit: {} tokens → {} LP shares", amount, shares_to_mint);
    Ok(())
}

// ─── Account validation ───────────────────────────────────────────────────────
#[derive(Accounts)]
pub struct Deposit<'info> {
    #[account(mut)]
    pub user: Signer<'info>,

    #[account(
        mut,
        seeds = [b"vault", vault_state.authority.as_ref()],
        bump  = vault_state.bump,
    )]
    pub vault_state: Account<'info, VaultState>,

    /// KYC record for the depositing wallet
    #[account(
        seeds  = [b"kyc", user.key().as_ref()],
        bump   = user_kyc_record.bump,
        seeds::program = lumina_kyc_hook::ID,
    )]
    pub user_kyc_record: Account<'info, KYCRecord>,

    pub rwa_mint: InterfaceAccount<'info, Mint>,

    #[account(
        mut,
        associated_token::mint      = rwa_mint,
        associated_token::authority = user,
        associated_token::token_program = token_program,
    )]
    pub user_token_account: InterfaceAccount<'info, TokenAccount>,

    #[account(
        mut,
        associated_token::mint      = rwa_mint,
        associated_token::authority = vault_state,
        associated_token::token_program = token_program,
    )]
    pub vault_token_account: InterfaceAccount<'info, TokenAccount>,

    /// LP share mint — owned by the vault PDA
    #[account(
        mut,
        seeds  = [b"lp-mint", vault_state.key().as_ref()],
        bump,
    )]
    pub lp_mint: Account<'info, anchor_spl::token::Mint>,

    #[account(
        init_if_needed,
        payer             = user,
        associated_token::mint      = lp_mint,
        associated_token::authority = user,
    )]
    pub user_lp_account: Account<'info, anchor_spl::token::TokenAccount>,

    pub token_program:    Program<'info, Token2022>,
    pub lp_token_program: Program<'info, Token>,
    pub system_program:   Program<'info, System>,

    /// Required by init_if_needed for associated token accounts
    pub associated_token_program: Program<'info, anchor_spl::associated_token::AssociatedToken>,
}
