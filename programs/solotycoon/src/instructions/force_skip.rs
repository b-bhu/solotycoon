use anchor_lang::prelude::*;

use crate::error::GameError;
use crate::logic;
use crate::state::{Game, GameStatus};

#[derive(Accounts)]
pub struct ForceSkip<'info> {
    #[account(mut)]
    pub game: Account<'info, Game>,

    /// Anyone may evict a player who blew the turn deadline.
    pub cranker: Signer<'info>,
}

/// Permissionless AFK protection: once the deadline passes, any signer can
/// pass the turn. A pending buy decision lapses as a decline.
pub fn handle_force_skip(ctx: Context<ForceSkip>) -> Result<()> {
    let game = &mut ctx.accounts.game;

    require!(game.status == GameStatus::Active, GameError::NotActive);

    let clock = Clock::get()?;
    require!(
        clock.unix_timestamp > game.turn_deadline,
        GameError::DeadlineNotReached
    );

    logic::advance_turn(game, clock.unix_timestamp);
    Ok(())
}
