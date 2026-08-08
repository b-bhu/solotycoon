use anchor_lang::prelude::*;

use crate::error::GameError;
use crate::logic;
use crate::state::{Game, GameStatus, SeatKind, TurnPhase};

#[derive(Accounts)]
pub struct BuyProperty<'info> {
    #[account(mut)]
    pub game: Account<'info, Game>,

    pub player: Signer<'info>,
}

pub fn handle_buy_property(ctx: Context<BuyProperty>) -> Result<()> {
    let game = &mut ctx.accounts.game;

    require!(game.status == GameStatus::Active, GameError::NotActive);
    require!(game.phase == TurnPhase::AwaitingBuyDecision, GameError::WrongPhase);

    let seat_idx = game.turn as usize;
    let seat = game.seats[seat_idx];
    require!(seat.kind == SeatKind::Human, GameError::SeatNotHuman);
    require!(seat.player == ctx.accounts.player.key(), GameError::NotYourTurn);

    logic::try_buy(game, seat_idx)?;

    // finish_action, not advance_turn: a purchase made off a doubles roll
    // still earns the official extra roll.
    let clock = Clock::get()?;
    logic::finish_action(game, clock.unix_timestamp);
    Ok(())
}
