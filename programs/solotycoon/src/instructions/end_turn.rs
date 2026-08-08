use anchor_lang::prelude::*;

use crate::error::GameError;
use crate::logic;
use crate::state::{Game, GameStatus, SeatKind, TurnPhase};

#[derive(Accounts)]
pub struct EndTurn<'info> {
    #[account(mut)]
    pub game: Account<'info, Game>,

    pub player: Signer<'info>,
}

/// Decline the pending purchase and pass the turn.
pub fn handle_end_turn(ctx: Context<EndTurn>) -> Result<()> {
    let game = &mut ctx.accounts.game;

    require!(game.status == GameStatus::Active, GameError::NotActive);
    require!(game.phase == TurnPhase::AwaitingBuyDecision, GameError::WrongPhase);

    let seat = game.seats[game.turn as usize];
    require!(seat.kind == SeatKind::Human, GameError::SeatNotHuman);
    require!(seat.player == ctx.accounts.player.key(), GameError::NotYourTurn);

    // Declining still honors a pending doubles re-roll.
    let clock = Clock::get()?;
    logic::finish_action(game, clock.unix_timestamp);
    Ok(())
}
