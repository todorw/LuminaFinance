use anchor_lang::prelude::*;
use anchor_spl::token::{Mint, Token};

use crate::errors::LuminaError;
use crate::state::VaultState;

/// Creates and initialises the LP share mint for this vault.
/// The mint's authority is the vault PDA — only the vault program
/// can ever mint or burn LP shares. Must be called once after
/// `initialize_vault` and before the first `deposit`.
pub fn handler(ctx: Context<InitLpMint>) -> Result<()> {
    // The account is created and initialized by Anchor's `init` constraint.
    // We just emit a log confirming the mint authority is the vault PDA.
    msg!(
        "LP mint initialized: {} | authority: {}",
        ctx.accounts.lp_mint.key(),
        ctx.accounts.vault_state.key(),
    );
    Ok(())
}

#[derive(Accounts)]
pub struct InitLpMint<'info> {
    /// Protocol authority — pays rent
    #[account(
        mut,
        constraint = authority.key() == vault_state.authority
            @ LuminaError::UnauthorizedAuthority
    )]
    pub authority: Signer<'info>,

    /// The vault state PDA (must already exist)
    #[account(
        seeds = [b"vault", authority.key().as_ref()],
        bump  = vault_state.bump,
    )]
    pub vault_state: Account<'info, VaultState>,

    /// LP share mint — PDA owned by this program.
    /// Mint authority = vault_state PDA (a program-owned account).
    /// This means only vault program logic can mint or burn LP shares.
    #[account(
        init,
        payer  = authority,
        seeds  = [b"lp-mint", vault_state.key().as_ref()],
        bump,
        mint::decimals  = 6,
        mint::authority = vault_state,
        mint::freeze_authority = vault_state,
    )]
    pub lp_mint: Account<'info, Mint>,

    pub system_program: Program<'info, System>,
    pub token_program:  Program<'info, Token>,
    pub rent:           Sysvar<'info, Rent>,
}
