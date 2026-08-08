use anchor_lang::prelude::*;

use crate::error::GameError;
use crate::logic;
use crate::state::{Game, GameStatus, SeatKind, TurnPhase};

#[derive(Accounts)]
pub struct PlayBotTurn<'info> {
    #[account(mut)]
    pub game: Account<'info, Game>,

    /// Anyone may crank a bot's turn — typically another player's client.
    pub cranker: Signer<'info>,
}

/// Permissionless crank: executes the current bot seat's entire turn
/// (roll, move, buy decision, rent) in a single transaction.
pub fn handle_play_bot_turn(ctx: Context<PlayBotTurn>) -> Result<()> {
    let game = &mut ctx.accounts.game;

    require!(game.status == GameStatus::Active, GameError::NotActive);
    require!(game.phase == TurnPhase::AwaitingRoll, GameError::WrongPhase);
    require!(
        game.seats[game.turn as usize].kind == SeatKind::Bot,
        GameError::SeatNotBot
    );

    let clock = Clock::get()?;
    let entropy = clock.slot ^ clock.unix_timestamp as u64;
    let (d1, d2) = logic::roll(game, entropy);
    logic::execute_roll(game, clock.unix_timestamp, d1, d2, true)
}
