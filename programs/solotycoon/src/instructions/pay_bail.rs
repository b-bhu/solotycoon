use anchor_lang::prelude::*;
use session_keys::{session_auth_or, Session, SessionError, SessionTokenV2};

use crate::constants::JAIL_FINE;
use crate::error::GameError;
use crate::logic;
use crate::state::{Game, GameStatus, SeatKind, TurnPhase};

/// `payer` signs — either the seat's own wallet, or a session key the wallet
/// authorized for this program. `player` names the seat either way.
#[derive(Accounts, Session)]
pub struct PayBail<'info> {
    #[account(mut)]
    pub game: Account<'info, Game>,

    pub payer: Signer<'info>,

    /// CHECK: seat owner; authority for the session token, matched against
    /// the seat below.
    pub player: UncheckedAccount<'info>,

    #[session(signer = payer, authority = player.key())]
    pub session_token: Option<Account<'info, SessionTokenV2>>,
}

/// Official rule: a jailed player may pay the $50 fine before rolling and
/// then take a normal turn.
#[session_auth_or(
    ctx.accounts.player.key() == ctx.accounts.payer.key(),
    SessionError::InvalidToken
)]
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
