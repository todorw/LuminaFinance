use anchor_lang::prelude::*;

// ─────────────────────────────────────────────────────────────────────────────
// KYCRecord  —  one account per wallet, owned by lumina_kyc_hook program
// PDA seeds: ["kyc", wallet_pubkey]
// ─────────────────────────────────────────────────────────────────────────────
#[account]
#[derive(Default)]
pub struct KYCRecord {
    /// The wallet this record belongs to
    pub wallet: Pubkey,             // 32

    /// True if the wallet has passed KYC verification
    pub is_verified: bool,          // 1

    /// True if the wallet has been flagged / sanctioned
    pub is_sanctioned: bool,        // 1

    /// ISO 3166-1 alpha-2 country code, e.g. b"US"
    pub jurisdiction: [u8; 2],      // 2

    /// Unix timestamp when this KYC record expires
    pub expiry: i64,                // 8

    /// 0 = Quadrata  |  1 = Civic  |  2 = Manual (internal)
    pub kyc_provider: u8,           // 1

    /// 0 = Retail  |  1 = Accredited Investor  |  2 = Institution
    pub tier: u8,                   // 1

    /// PDA bump seed
    pub bump: u8,                   // 1

    /// Reserved — allows future fields without account reallocation
    pub _padding: [u8; 16],         // 16
    // ─── Total: 63 bytes + 8 discriminator = 71 bytes ─────────────────────
}

impl KYCRecord {
    pub const LEN: usize = 8    // discriminator
        + 32   // wallet
        + 1    // is_verified
        + 1    // is_sanctioned
        + 2    // jurisdiction
        + 8    // expiry
        + 1    // kyc_provider
        + 1    // tier
        + 1    // bump
        + 16   // _padding
        + 32;  // extra headroom
}

// ─── KYC provider enum (for readability in off-chain tooling) ─────────────────
#[derive(AnchorSerialize, AnchorDeserialize, Clone, PartialEq, Eq)]
#[repr(u8)]
pub enum KYCProvider {
    Quadrata = 0,
    Civic    = 1,
    Manual   = 2,
}

// ─── User tier enum ───────────────────────────────────────────────────────────
#[derive(AnchorSerialize, AnchorDeserialize, Clone, PartialEq, Eq)]
#[repr(u8)]
pub enum UserTier {
    Retail              = 0,
    AccreditedInvestor  = 1,
    Institution         = 2,
}

// ─── Instruction params ───────────────────────────────────────────────────────
#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct KYCParams {
    /// ISO 3166-1 alpha-2 country code
    pub jurisdiction: [u8; 2],
    /// Unix timestamp when this passport expires
    pub expiry_timestamp: i64,
    /// 0 = Quadrata  |  1 = Civic  |  2 = Manual
    pub provider: u8,
    /// 0 = Retail  |  1 = Accredited  |  2 = Institution
    pub tier: u8,
}
