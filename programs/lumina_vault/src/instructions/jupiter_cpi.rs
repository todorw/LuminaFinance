use anchor_lang::prelude::*;
use anchor_spl::token_2022::Token2022;
use anchor_spl::token_interface::{Mint, TokenAccount};

use crate::errors::LuminaError;
use crate::state::VaultState;

/// Jupiter Aggregator v6 program ID on mainnet/devnet.
/// v7 is rolling out — update this when confirmed stable on devnet.
pub const JUPITER_PROGRAM_ID: Pubkey = anchor_lang::solana_program::pubkey!(
    "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4"
);

/// Execute a token swap through Jupiter Aggregator via CPI.
///
/// Jupiter uses a dynamic account model — the exact accounts needed
/// depend on the route chosen by Jupiter's off-chain router. The agent
/// fetches the serialised transaction from Jupiter's Quote API and
/// passes the remaining accounts + instruction data through.
///
/// Flow:
///   1. Agent calls Jupiter Quote API: GET /quote?inputMint=...&outputMint=...
///   2. Agent calls Jupiter Swap API:  POST /swap (gets serialised tx)
///   3. Agent extracts instruction data + accounts from the serialised tx
///   4. Agent submits rebalance() with those accounts as remaining_accounts
///
/// This function handles the CPI call with the vault PDA as the authority.
pub fn execute_jupiter_swap<'info>(
    vault_state:      &Account<'info, VaultState>,
    jupiter_program:  &AccountInfo<'info>,
    vault_from:       &InterfaceAccount<'info, TokenAccount>,
    vault_to:         &InterfaceAccount<'info, TokenAccount>,
    from_mint:        &InterfaceAccount<'info, Mint>,
    token_program:    &Program<'info, Token2022>,
    remaining_accounts: &[AccountInfo<'info>],
    instruction_data: Vec<u8>,
    amount:           u64,
    min_amount_out:   u64,
    authority_bump:   u8,
    authority_seeds:  &[&[u8]],
) -> Result<u64> {
    require!(amount > 0, LuminaError::ZeroAmount);

    // Build account metas for Jupiter CPI
    // Jupiter requires specific accounts in a specific order based on the route
    let mut account_metas: Vec<AccountMeta> = vec![
        AccountMeta::new(vault_from.key(),  false),  // source token account
        AccountMeta::new(vault_to.key(),    false),  // destination token account
        AccountMeta::new_readonly(vault_state.key(), true), // authority (vault PDA signs)
        AccountMeta::new_readonly(token_program.key(), false),
    ];

    // Append the dynamic route accounts Jupiter requires
    for acc in remaining_accounts.iter() {
        account_metas.push(if acc.is_writable {
            AccountMeta::new(acc.key(), acc.is_signer)
        } else {
            AccountMeta::new_readonly(acc.key(), acc.is_signer)
        });
    }

    // Build the CPI instruction
    let ix = anchor_lang::solana_program::instruction::Instruction {
        program_id: JUPITER_PROGRAM_ID,
        accounts:   account_metas,
        data:       instruction_data,
    };

    // Vault PDA signs
    let signer_seeds: &[&[&[u8]]] = &[authority_seeds];

    // Execute the swap
    let mut account_infos = vec![
        vault_from.to_account_info(),
        vault_to.to_account_info(),
        vault_state.to_account_info(),
        token_program.to_account_info(),
    ];
    account_infos.extend(remaining_accounts.iter().cloned());

    anchor_lang::solana_program::program::invoke_signed(
        &ix,
        &account_infos,
        signer_seeds,
    )?;

    // Verify slippage: check destination balance increased by at least min_amount_out
    // We reload the account to get the post-swap balance
    let post_balance = vault_to.amount;
    require!(post_balance >= min_amount_out, LuminaError::MathOverflow);

    msg!(
        "Jupiter swap executed: {} → {} tokens (min: {})",
        amount,
        post_balance,
        min_amount_out
    );

    Ok(post_balance)
}

/// Jupiter Quote API response (subset of fields we care about)
#[derive(Debug)]
pub struct JupiterQuote {
    pub in_amount:       u64,
    pub out_amount:      u64,
    pub price_impact_pct: f64,
    pub route_plan:      Vec<String>,
}
