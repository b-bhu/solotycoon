use anchor_lang::prelude::*;

use crate::constants::JAIL_FINE;
use crate::error::GameError;
use crate::logic;
use crate::state::{Game, GameStatus, SeatKind, TurnPhase};

#[derive(Accounts)]
pub struct PayBail<'info> {
    #[account(mut)]
    pub game: Account<'info, Game>,

    pub player: Signer<'info>,
}

/// Official rule: a jailed player may pay the $50 fine before rolling and
/// then take a normal turn.
pub fn handle_pay_bail(ctx: Context<PayBail>) -> Result<()> {
    let game = &mut ctx.accounts.game;

    require!(game.status == GameStatus::Active, GameError::NotActive);
    require!(game.phase == TurnPhase::AwaitingRoll, GameError::WrongPhase);

    let seat_idx = game.turn as usize;
    let seat = game.seats[seat_idx];
    require!(seat.kind == SeatKind::Human, GameError::SeatNotHuman);
    require!(seat.player == ctx.accounts.player.key(), GameError::NotYourTurn);
    require!(seat.in_jail, GameError::NotInJail);
    require!(seat.balance >= JAIL_FINE, GameError::CannotAfford);

    logic::pay(game, seat_idx, None, JAIL_FINE);
    game.seats[seat_idx].in_jail = false;
    game.seats[seat_idx].jail_turns = 0;

    // Phase stays AwaitingRoll — the player now rolls a normal turn.
    Ok(())
}
