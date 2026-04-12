use anchor_lang::prelude::*;

pub mod errors;
pub mod events;
pub mod state;
pub mod instructions;

use instructions::*;
use state::{KYCParams, KYCRecord};

declare_id!("LMNAHOOKxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx");

/// Sanctioned country codes (ISO 3166-1 alpha-2, packed as u16 big-endian).
/// Expand this list as needed — currently: KP (North Korea), IR (Iran),
/// SY (Syria), CU (Cuba), RU (Russia — placeholder, remove if not required).
pub const SANCTIONED_JURISDICTIONS: &[[u8; 2]] = &[
    *b"KP", *b"IR", *b"SY", *b"CU",
];

/// The authorised KYC oracle that may write KYCRecord accounts.
/// Replace with your Quadrata / Civic oracle wallet after deploy.
pub const KYC_ORACLE_PUBKEY: Pubkey = anchor_lang::solana_program::pubkey!(
    "KYCORCLxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
);

#[program]
pub mod lumina_kyc_hook {
    use super::*;

    /// Called automatically by Token-2022 on every transfer of an RWA mint
    /// that has this program registered as its Transfer Hook.
    ///
    /// If this instruction returns an error the token transfer is REJECTED
    /// at the protocol level — there is no workaround.
    pub fn execute(ctx: Context<Execute>, amount: u64) -> Result<()> {
        instructions::execute::handler(ctx, amount)
    }

    /// Write a verified KYC record for a wallet.
    /// Only callable by the KYC oracle (`KYC_ORACLE_PUBKEY`).
    pub fn register_kyc(ctx: Context<RegisterKYC>, params: KYCParams) -> Result<()> {
        instructions::register::handler(ctx, params)
    }

    /// Revoke a KYC record (sanctions hit, expired docs, etc.)
    /// Only callable by the KYC oracle.
    pub fn revoke_kyc(ctx: Context<RevokeKYC>) -> Result<()> {
        instructions::revoke::handler(ctx)
    }

    /// Renew an existing KYC record with a new expiry timestamp.
    pub fn renew_kyc(ctx: Context<RenewKYC>, new_expiry: i64) -> Result<()> {
        instructions::renew::handler(ctx, new_expiry)
    }
}
