use anchor_lang::prelude::*;

#[error_code]
pub enum HookError {
    #[msg("Source wallet does not have a valid KYC record")]
    SourceNotKYCd,

    #[msg("Destination wallet does not have a valid KYC record")]
    DestinationNotKYCd,

    #[msg("KYC passport has expired — wallet must re-verify")]
    KYCExpired,

    #[msg("Wallet is in a sanctioned jurisdiction")]
    SanctionedJurisdiction,

    #[msg("Wallet has been flagged as sanctioned")]
    WalletSanctioned,

    #[msg("Caller is not the authorised KYC oracle")]
    UnauthorizedOracle,

    #[msg("KYC expiry must be in the future")]
    InvalidExpiry,

    #[msg("Cannot revoke a record that is already revoked")]
    AlreadyRevoked,
}
