use anchor_lang::prelude::*;
use session_keys::{session_auth_or, Session, SessionError, SessionTokenV2};

use crate::error::GameError;
use crate::logic;
use crate::state::{Game, GameStatus, SeatKind, TurnPhase};

/// `payer` signs — either the seat's own wallet, or a session key the wallet
/// authorized for this program. `player` names the seat either way, so the
/// game logic never has to care which one it was.
#[derive(Accounts, Session)]
pub struct RollDice<'info> {
    #[account(mut)]
    pub game: Account<'info, Game>,

    pub payer: Signer<'info>,

    /// CHECK: seat owner; authority for the session token, matched against
    /// the seat below.
    pub player: UncheckedAccount<'info>,

    #[session(signer = payer, authority = player.key())]
    pub session_token: Option<Account<'info, SessionTokenV2>>,
}

#[session_auth_or(
    ctx.accounts.player.key() == ctx.accounts.payer.key(),
    SessionError::InvalidToken
)]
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
