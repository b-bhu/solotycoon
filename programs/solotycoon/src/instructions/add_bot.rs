use anchor_lang::prelude::*;

use crate::constants::{MAX_SEATS, STARTING_CASH};
use crate::error::GameError;
use crate::state::{Game, GameStatus, Seat, SeatKind};

#[derive(Accounts)]
pub struct AddBot<'info> {
    #[account(mut, has_one = creator @ GameError::NotCreator)]
    pub game: Account<'info, Game>,

    pub creator: Signer<'info>,
}

pub fn handle_add_bot(ctx: Context<AddBot>) -> Result<()> {
    let game = &mut ctx.accounts.game;

    require!(game.status == GameStatus::Lobby, GameError::NotInLobby);
    require!(game.seat_count < MAX_SEATS as u8, GameError::GameFull);

    let seat_index = game.seat_count as usize;
    game.seats[seat_index] = Seat {
        kind: SeatKind::Bot,
        player: Pubkey::default(),
        balance: STARTING_CASH,
        position: 0,
        in_jail: false,
        jail_turns: 0,
        bankrupt: false,
    };
    game.seat_count += 1;

    Ok(())
}