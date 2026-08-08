use anchor_lang::prelude::*;

use crate::constants::{BOARD_SIZE, MAX_SEATS, STARTING_CASH, UNOWNED};
use crate::state::{Game, GameStatus, Seat, SeatKind, Tile, TurnPhase};

#[derive(Accounts)]
#[instruction(game_id: u64)]
pub struct CreateGame<'info> {
    #[account(
        init,
        payer = creator,
        space = 8 + Game::INIT_SPACE,
        seeds = [b"game", creator.key().as_ref(), &game_id.to_le_bytes()],
        bump,
    )]
    pub game: Account<'info, Game>,

    #[account(mut)]
    pub creator: Signer<'info>,

    pub system_program: Program<'info, System>,
}

pub fn handle_create_game(ctx: Context<CreateGame>, game_id: u64) -> Result<()> {
    let game = &mut ctx.accounts.game;

    game.game_id = game_id;
    game.creator = ctx.accounts.creator.key();
    game.status = GameStatus::Lobby;
    game.seats = [Seat::EMPTY; MAX_SEATS];
    game.board = [Tile { owner: UNOWNED, level: 0 }; BOARD_SIZE];

    // The creator takes seat 0 in the same transaction — no separate join needed.
    game.seats[0] = Seat {
        kind: SeatKind::Human,
        player: ctx.accounts.creator.key(),
        balance: STARTING_CASH,
        position: 0,
        in_jail: false,
        jail_turns: 0,
        bankrupt: false,
    };
    game.seat_count = 1;

    game.turn = 0;
    game.phase = TurnPhase::AwaitingRoll;
    game.round = 0;
    game.turn_deadline = 0;
    game.doubles_count = 0;
    game.last_roll = [0, 0];
    game.winner = 0;
    let clock = Clock::get()?;
    game.rng_seed = ((clock.slot << 32) ^ clock.unix_timestamp as u64) | 1;
    game.bump = ctx.bumps.game;

    Ok(())
}