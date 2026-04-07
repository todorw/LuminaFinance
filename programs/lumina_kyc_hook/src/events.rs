use anchor_lang::prelude::*;

#[event]
pub struct KYCTransferApproved {
    pub source:      Pubkey,
    pub destination: Pubkey,
    pub amount:      u64,
    pub timestamp:   i64,
}

#[event]
pub struct KYCTransferBlocked {
    pub source:      Pubkey,
    pub destination: Pubkey,
    pub reason:      String,
    pub timestamp:   i64,
}

#[event]
pub struct KYCRegistered {
    pub wallet:       Pubkey,
    pub provider:     u8,
    pub tier:         u8,
    pub jurisdiction: [u8; 2],
    pub expiry:       i64,
    pub timestamp:    i64,
}

#[event]
pub struct KYCRevoked {
    pub wallet:    Pubkey,
    pub oracle:    Pubkey,
    pub timestamp: i64,
}

#[event]
pub struct KYCRenewed {
    pub wallet:     Pubkey,
    pub new_expiry: i64,
    pub timestamp:  i64,
}
