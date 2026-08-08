use anchor_lang::prelude::*;
use ephemeral_rollups_sdk::anchor::delegate;
use ephemeral_rollups_sdk::cpi::DelegateConfig;

use crate::error::GameError;
use crate::state::{Game, GameStatus};

/// Checks the game account out to the Ephemeral Rollup. Called by the
/// creator right after `start_game` (same transaction, second instruction);
/// from then on the whole match runs gasless at ER speed.
#[delegate]
#[derive(Accounts)]
#[instruction(game_id: u64)]
pub struct DelegateGame<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,

    /// CHECK: PDA identity is enforced by the seeds; kept raw because the
    /// delegation CPI reassigns the account's owner.
    #[account(mut, del, seeds = [b"game", payer.key().as_ref(), &game_id.to_le_bytes()], bump)]
    pub game: UncheckedAccount<'info>,
}

pub fn handle_delegate_game(ctx: Context<DelegateGame>, game_id: u64) -> Result<()> {
    // The raw account still holds Game data until the CPI moves it: verify
    // the match actually started before shipping it to the ER.
    {
        let data = ctx.accounts.game.try_borrow_data()?;
        let game = Game::try_deserialize(&mut data.as_ref())?;
        require!(game.status == GameStatus::Active, GameError::NotActive);
    }

    let payer_key = ctx.accounts.payer.key();
    let game_id_bytes = game_id.to_le_bytes();
    ctx.accounts.delegate_game(
        &ctx.accounts.payer,
        &[b"game", payer_key.as_ref(), &game_id_bytes],
        DelegateConfig {
            // Optional explicit ER validator, passed as a remaining account.
            validator: ctx.remaining_accounts.first().map(|acc| acc.key()),
            ..Default::default()
        },
    )?;
    Ok(())
}
