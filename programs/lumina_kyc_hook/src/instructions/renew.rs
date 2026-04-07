use anchor_lang::prelude::*;

use crate::errors::HookError;
use crate::events::KYCRenewed;
use crate::state::KYCRecord;
use crate::KYC_ORACLE_PUBKEY;

pub fn handler(ctx: Context<RenewKYC>, new_expiry: i64) -> Result<()> {
    let clock = Clock::get()?;

    require!(new_expiry > clock.unix_timestamp, HookError::InvalidExpiry);

    let record       = &mut ctx.accounts.kyc_record;
    record.expiry    = new_expiry;
    record.is_verified = true; // renewing implicitly re-verifies

    emit!(KYCRenewed {
        wallet:     record.wallet,
        new_expiry,
        timestamp:  clock.unix_timestamp,
    });

    msg!("KYC renewed for {} until {}", record.wallet, new_expiry);
    Ok(())
}

#[derive(Accounts)]
pub struct RenewKYC<'info> {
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
