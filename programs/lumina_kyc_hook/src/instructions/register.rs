use anchor_lang::prelude::*;

use crate::errors::HookError;
use crate::events::{KYCRegistered, KYCRenewed, KYCRevoked};
use crate::state::{KYCParams, KYCRecord};
use crate::KYC_ORACLE_PUBKEY;

// ─── register_kyc ─────────────────────────────────────────────────────────────
pub fn handler(ctx: Context<RegisterKYC>, params: KYCParams) -> Result<()> {
    let clock = Clock::get()?;

    require!(
        params.expiry_timestamp > clock.unix_timestamp,
        HookError::InvalidExpiry
    );

    let record = &mut ctx.accounts.kyc_record;
    record.wallet        = ctx.accounts.wallet.key();
    record.is_verified   = true;
    record.is_sanctioned = false;
    record.jurisdiction  = params.jurisdiction;
    record.expiry        = params.expiry_timestamp;
    record.kyc_provider  = params.provider;
    record.tier          = params.tier;
    record.bump          = ctx.bumps.kyc_record;
    record._padding      = [0u8; 16];

    emit!(KYCRegistered {
        wallet:       record.wallet,
        provider:     record.kyc_provider,
        tier:         record.tier,
        jurisdiction: record.jurisdiction,
        expiry:       record.expiry,
        timestamp:    clock.unix_timestamp,
    });

    msg!(
        "KYC registered for {} | provider={} tier={} expiry={}",
        record.wallet,
        record.kyc_provider,
        record.tier,
        record.expiry,
    );

    Ok(())
}

#[derive(Accounts)]
pub struct RegisterKYC<'info> {
    #[account(
        mut,
        constraint = kyc_oracle.key() == KYC_ORACLE_PUBKEY
            @ HookError::UnauthorizedOracle
    )]
    pub kyc_oracle: Signer<'info>,

    /// The wallet being verified
    /// CHECK: We only store the pubkey — no signing required here
    pub wallet: UncheckedAccount<'info>,

    #[account(
        init,
        payer  = kyc_oracle,
        space  = KYCRecord::LEN,
        seeds  = [b"kyc", wallet.key().as_ref()],
        bump,
    )]
    pub kyc_record: Account<'info, KYCRecord>,

    pub system_program: Program<'info, System>,
}
