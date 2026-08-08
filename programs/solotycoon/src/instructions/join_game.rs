use anchor_lang::prelude::*;

use crate::constants::{MAX_SEATS, STARTING_CASH};
use crate::error::GameError;
use crate::state::{Game, GameStatus, Seat, SeatKind};

#[derive(Accounts)]
pub struct JoinGame<'info> {
    #[account(mut)]
    pub game: Account<'info, Game>,

    pub player: Signer<'info>,
}

pub fn handle_join_game(ctx: Context<JoinGame>) -> Result<()> {
    let game = &mut ctx.accounts.game;
    let player_key = ctx.accounts.player.key();

    // Check 1: you can only join a game that hasn't started.
    require!(game.status == GameStatus::Lobby, GameError::NotInLobby);

    // Check 2: there must be a free seat.
    require!(game.seat_count < MAX_SEATS as u8, GameError::GameFull);

    // Check 3: this wallet must not already be sitting at the table.
    for seat in game.seats.iter() {
        if seat.kind == SeatKind::Human && seat.player == player_key {
            return err!(GameError::AlreadySeated);
        }
    }

let seat_index = game.seat_count as usize;
game.seats[seat_index] = Seat {
    kind: SeatKind::Human,
    player: player_key,
    balance: STARTING_CASH,
    position: 0,
    in_jail: false,
    jail_turns: 0,
    bankrupt: false,
};
game.seat_count += 1;

    Ok(())
}