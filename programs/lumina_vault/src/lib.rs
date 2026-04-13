use anchor_lang::prelude::*;
use anchor_spl::token_2022::Token2022;
use anchor_spl::token_interface::{Mint, TokenAccount};

pub mod errors;
pub mod events;
pub mod instructions;
pub mod state;

use instructions::*;

declare_id!("LMNAVLTxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx");

#[program]
pub mod lumina_vault {
    use super::*;

    /// Initialize a new Lumina Strategy Vault.
    /// Must be called once by the protocol deployer before any deposits.
    pub fn initialize_vault(
        ctx: Context<InitializeVault>,
        params: VaultInitParams,
    ) -> Result<()> {
        instructions::initialize::handler(ctx, params)
    }

    /// Admin: create and initialise the LP share mint for this vault.
    /// Must be called once after `initialize_vault`, before first deposit.
    /// The mint authority is the vault PDA — only vault logic can mint/burn.
    pub fn init_lp_mint(ctx: Context<InitLpMint>) -> Result<()> {
        instructions::init_lp_mint::handler(ctx)
    }

    /// Deposit RWA tokens into the vault and receive LP shares.
    /// Requires the depositor to have a valid KYC record.
    pub fn deposit(ctx: Context<Deposit>, amount: u64) -> Result<()> {
        instructions::deposit::handler(ctx, amount)
    }

    /// Withdraw RWA tokens by burning LP shares.
    /// Withdrawal amount is proportional to share of total vault assets.
    pub fn withdraw(ctx: Context<Withdraw>, shares: u64) -> Result<()> {
        instructions::withdraw::handler(ctx, shares)
    }

    /// Agent-only: rebalance vault allocation between two RWA assets.
    /// Only callable by the registered agent_authority (TEE wallet).
    pub fn rebalance(
        ctx: Context<Rebalance>,
        params: RebalanceParams,
    ) -> Result<()> {
        instructions::rebalance::handler(ctx, params)
    }

    /// Harvest accrued performance fees and send to treasury.
    /// Permissionless — anyone can call this, but fees go to protocol.
    pub fn harvest_fees(ctx: Context<HarvestFees>) -> Result<()> {
        instructions::harvest::handler(ctx)
    }

    /// Admin: pause or unpause the vault in case of emergency.
    pub fn set_paused(ctx: Context<SetPaused>, paused: bool) -> Result<()> {
        instructions::admin::set_paused_handler(ctx, paused)
    }

    /// Admin: update the agent authority (rotate TEE wallet).
    pub fn update_agent_authority(
        ctx: Context<UpdateAgentAuthority>,
        new_agent: Pubkey,
    ) -> Result<()> {
        instructions::admin::update_agent_handler(ctx, new_agent)
    }

    /// Admin: update strategy config params.
    pub fn update_strategy_config(
        ctx: Context<UpdateStrategyConfig>,
        config: StrategyConfig,
    ) -> Result<()> {
        instructions::admin::update_config_handler(ctx, config)
    }
}
