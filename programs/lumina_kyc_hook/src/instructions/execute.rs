use anchor_lang::prelude::*;
use anchor_spl::token_interface::TokenAccount;

use crate::errors::HookError;
use crate::events::{KYCTransferApproved, KYCTransferBlocked};
use crate::state::KYCRecord;
use crate::{KYC_ORACLE_PUBKEY, SANCTIONED_JURISDICTIONS};

/// This handler is invoked by Token-2022 on every transfer of any mint
/// that has lumina_kyc_hook registered as its Transfer Hook program.
///
/// The instruction name MUST be `execute` and match the interface defined in
/// spl-transfer-hook-interface. Any error returned here causes the transfer
/// to be rejected at the runtime level.
pub fn handler(ctx: Context<Execute>, amount: u64) -> Result<()> {
    let clock = Clock::get()?;

    let source_kyc = &ctx.accounts.source_kyc_record;
    let dest_kyc   = &ctx.accounts.destination_kyc_record;

    // ── Source wallet checks ───────────────────────────────────────────────
    if !source_kyc.is_verified {
        emit!(KYCTransferBlocked {
            source:      ctx.accounts.source_token_account.key(),
            destination: ctx.accounts.destination_token_account.key(),
            reason:      "source_not_kycd".to_string(),
            timestamp:   clock.unix_timestamp,
        });
        return err!(HookError::SourceNotKYCd);
    }
    if source_kyc.is_sanctioned {
        return err!(HookError::WalletSanctioned);
    }
    if source_kyc.expiry <= clock.unix_timestamp {
        return err!(HookError::KYCExpired);
    }
    if SANCTIONED_JURISDICTIONS.contains(&source_kyc.jurisdiction) {
        return err!(HookError::SanctionedJurisdiction);
    }

    // ── Destination wallet checks ─────────────────────────────────────────
    if !dest_kyc.is_verified {
        emit!(KYCTransferBlocked {
            source:      ctx.accounts.source_token_account.key(),
            destination: ctx.accounts.destination_token_account.key(),
            reason:      "destination_not_kycd".to_string(),
            timestamp:   clock.unix_timestamp,
        });
        return err!(HookError::DestinationNotKYCd);
    }
    if dest_kyc.is_sanctioned {
        return err!(HookError::WalletSanctioned);
    }
    if dest_kyc.expiry <= clock.unix_timestamp {
        return err!(HookError::KYCExpired);
    }
    if SANCTIONED_JURISDICTIONS.contains(&dest_kyc.jurisdiction) {
        return err!(HookError::SanctionedJurisdiction);
    }

    // ── All checks passed ─────────────────────────────────────────────────
    emit!(KYCTransferApproved {
        source:      ctx.accounts.source_token_account.key(),
        destination: ctx.accounts.destination_token_account.key(),
        amount,
        timestamp:   clock.unix_timestamp,
    });

    Ok(())
}

/// Account layout required by spl-transfer-hook-interface.
/// The first 4 accounts MUST be in this exact order.
#[derive(Accounts)]
pub struct Execute<'info> {
    /// Source token account (the sender)
    #[account(token::token_program = anchor_spl::token_2022::ID)]
    pub source_token_account: InterfaceAccount<'info, TokenAccount>,

    /// The RWA mint
    pub mint: InterfaceAccount<'info, anchor_spl::token_interface::Mint>,

    /// Destination token account (the receiver)
    #[account(token::token_program = anchor_spl::token_2022::ID)]
    pub destination_token_account: InterfaceAccount<'info, TokenAccount>,

    /// The wallet initiating the transfer
    pub authority: Signer<'info>,

    // ── Extra accounts added via ExtraAccountMetaList ─────────────────────
    /// KYC record for the source wallet
    #[account(
        seeds  = [b"kyc", source_token_account.owner.as_ref()],
        bump   = source_kyc_record.bump,
    )]
    pub source_kyc_record: Account<'info, KYCRecord>,

    /// KYC record for the destination wallet
    #[account(
        seeds  = [b"kyc", destination_token_account.owner.as_ref()],
        bump   = destination_kyc_record.bump,
    )]
    pub destination_kyc_record: Account<'info, KYCRecord>,
}
