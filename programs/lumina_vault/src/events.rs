use anchor_lang::prelude::*;

#[event]
pub struct VaultInitialized {
    pub vault:           Pubkey,
    pub agent_authority: Pubkey,
    pub fee_recipient:   Pubkey,
    pub timestamp:       i64,
}

#[event]
pub struct Deposited {
    pub user:               Pubkey,
    pub amount:             u64,
    pub shares_minted:      u64,
    pub vault_total_assets: u64,
    pub vault_total_shares: u64,
    pub timestamp:          i64,
}

#[event]
pub struct Withdrawn {
    pub user:               Pubkey,
    pub shares_burned:      u64,
    pub amount_returned:    u64,
    pub vault_total_assets: u64,
    pub vault_total_shares: u64,
    pub timestamp:          i64,
}

#[event]
pub struct RebalanceTriggered {
    pub from_asset:       Pubkey,
    pub to_asset:         Pubkey,
    pub amount_in:        u64,
    pub amount_out:       u64,
    pub yield_spread_bps: u16,
    pub agent:            Pubkey,
    pub timestamp:        i64,
}

#[event]
pub struct FeesHarvested {
    pub yield_generated: u64,
    pub fee_collected:   u64,
    pub treasury:        Pubkey,
    pub timestamp:       i64,
}

#[event]
pub struct VaultPausedEvent {
    pub paused:    bool,
    pub authority: Pubkey,
    pub timestamp: i64,
}

#[event]
pub struct AgentAuthorityUpdated {
    pub old_agent:  Pubkey,
    pub new_agent:  Pubkey,
    pub authority:  Pubkey,
    pub timestamp:  i64,
}
