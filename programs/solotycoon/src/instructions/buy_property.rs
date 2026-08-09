use anchor_lang::prelude::*;
use session_keys::{session_auth_or, Session, SessionError, SessionTokenV2};

use crate::error::GameError;
use crate::logic;
use crate::state::{Game, GameStatus, SeatKind, TurnPhase};

/// `payer` signs — either the seat's own wallet, or a session key the wallet
/// authorized for this program. `player` names the seat either way.
#[derive(Accounts, Session)]
pub struct BuyProperty<'info> {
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
