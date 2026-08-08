use anchor_lang::prelude::*;

use crate::error::GameError;
use crate::logic;
use crate::state::{Game, GameStatus, SeatKind, TurnPhase};

#[derive(Accounts)]
pub struct RollDice<'info> {
    #[account(mut)]
    pub game: Account<'info, Game>,

    pub player: Signer<'info>,
}

pub fn handle_roll_dice(ctx: Context<RollDice>) -> Result<()> {
    let game = &mut ctx.accounts.game;

    require!(game.status == GameStatus::Active, GameError::NotActive);
    require!(game.phase == TurnPhase::AwaitingRoll, GameError::WrongPhase);

    let seat = game.seats[game.turn as usize];
    require!(seat.kind == SeatKind::Human, GameError::SeatNotHuman);
    require!(seat.player == ctx.accounts.player.key(), GameError::NotYourTurn);

    let clock = Clock::get()?;
    let entropy = clock.slot ^ clock.unix_timestamp as u64;
    let (d1, d2) = logic::roll(game, entropy);
    logic::execute_roll(game, clock.unix_timestamp, d1, d2, false)
}
