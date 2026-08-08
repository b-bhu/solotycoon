use anchor_lang::prelude::*;

use crate::constants::TURN_SECONDS;
use crate::error::GameError;
use crate::state::{Game, GameStatus};

#[derive(Accounts)]
pub struct StartGame<'info> {
    #[account(mut, has_one = creator @ GameError::NotCreator)]
    pub game: Account<'info, Game>,

    pub creator: Signer<'info>,
}

pub fn handle_start_game(ctx: Context<StartGame>) -> Result<()> {
    let game = &mut ctx.accounts.game;

    require!(game.status == GameStatus::Lobby, GameError::NotInLobby);
    require!(game.seat_count >= 2, GameError::NotEnoughPlayers);

    game.status = GameStatus::Active;

    let clock = Clock::get()?;
    game.turn_deadline = clock.unix_timestamp + TURN_SECONDS;

    Ok(())
}