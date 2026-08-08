use anchor_lang::prelude::*;
use ephemeral_rollups_sdk::anchor::commit;
// FoldableIntentBuilder provides the chained commit/undelegate methods; the
// #[ephemeral] macro only injects it inside lib.rs's program module.
use ephemeral_rollups_sdk::ephem::{FoldableIntentBuilder, MagicIntentBundleBuilder};

use crate::error::GameError;
use crate::state::{Game, GameStatus};

/// Permissionless crank, runs on the ER: once the match has ended, anyone
/// can commit the final state back to the base layer and undelegate the
/// game account. The result becomes permanent Solana history.
#[commit]
#[derive(Accounts)]
pub struct SettleGame<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,

    #[account(mut)]
    pub game: Account<'info, Game>,
}

pub fn handle_settle_game(ctx: Context<SettleGame>) -> Result<()> {
    require!(
        ctx.accounts.game.status == GameStatus::Ended,
        GameError::NotEnded
    );

    MagicIntentBundleBuilder::new(
        ctx.accounts.payer.to_account_info(),
        ctx.accounts.magic_context.to_account_info(),
        ctx.accounts.magic_program.to_account_info(),
    )
    .commit_and_undelegate(&[ctx.accounts.game.to_account_info()])
    .build_and_invoke()?;
    Ok(())
}
