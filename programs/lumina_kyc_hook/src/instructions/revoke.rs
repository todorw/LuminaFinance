use anchor_lang::prelude::*;

use crate::errors::HookError;
use crate::events::KYCRevoked;
use crate::state::KYCRecord;
use crate::KYC_ORACLE_PUBKEY;

pub fn handler(ctx: Context<RevokeKYC>) -> Result<()> {
    let record = &mut ctx.accounts.kyc_record;

    require!(!record.is_sanctioned, HookError::AlreadyRevoked);

    record.is_verified   = false;
    record.is_sanctioned = true;

    emit!(KYCRevoked {
        wallet:    record.wallet,
        oracle:    ctx.accounts.kyc_oracle.key(),
        timestamp: Clock::get()?.unix_timestamp,
    });

    msg!("KYC revoked for {}", record.wallet);
    Ok(())
}

#[derive(Accounts)]
pub struct RevokeKYC<'info> {
    #[account(
        constraint = kyc_oracle.key() == KYC_ORACLE_PUBKEY
            @ HookError::UnauthorizedOracle
    )]
    pub kyc_oracle: Signer<'info>,

    #[account(
        mut,
        seeds = [b"kyc", kyc_record.wallet.as_ref()],
        bump  = kyc_record.bump,
    )]
    pub kyc_record: Account<'info, KYCRecord>,
}
