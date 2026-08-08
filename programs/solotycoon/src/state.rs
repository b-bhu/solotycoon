use anchor_lang::prelude::*;
use crate::constants::{BOARD_SIZE, MAX_SEATS};
/// Lifecycle of a match. One account = one match, cradle to grave.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Debug, InitSpace)]
pub enum GameStatus {
    Lobby,
    Active,
    Ended,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Debug, InitSpace)]
pub enum SeatKind {
    Empty,
    Human,
    Bot,
}

/// One participant. `player` is only meaningful when `kind == Human`.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Debug, InitSpace)]
pub struct Seat {
    pub kind: SeatKind,
    pub player: Pubkey,
    pub balance: u64,
    pub position: u8,
    pub in_jail: bool,
    pub jail_turns: u8,
    pub bankrupt: bool,
}

/// Per-tile *mutable* state only. Prices/rents/names are constants in the program.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Debug, InitSpace)]
pub struct Tile {
    /// Seat index of the owner, or `UNOWNED`.
    pub owner: u8,
    /// 0–4 = houses, 5 = hotel. Only meaningful on property tiles.
    pub level: u8,
}

/// What the current player owes the game loop next.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Debug, InitSpace)]
pub enum TurnPhase {
    AwaitingRoll,
    AwaitingBuyDecision,
}

#[account]
#[derive(InitSpace)]
pub struct Game {
    pub game_id: u64,
    pub creator: Pubkey,
    pub status: GameStatus,
    pub seats: [Seat; MAX_SEATS],
    pub seat_count: u8,
    pub board: [Tile; BOARD_SIZE],
    /// Seat index whose turn it is.
    pub turn: u8,
    pub phase: TurnPhase,
    /// Full rounds completed; the demo-friendly game cap lives here.
    pub round: u16,
    /// Unix timestamp after which anyone may crank `force_skip`.
    pub turn_deadline: i64,
    /// Consecutive doubles this turn (3 → jail, classic rule).
    pub doubles_count: u8,
    pub last_roll: [u8; 2],
    /// Seat index of the winner; meaningful once `status == Ended`.
    pub winner: u8,
    /// xorshift state for dice; seeded at creation, remixed with clock entropy
    /// every roll. Swappable for MagicBlock's ephemeral VRF behind `logic::roll`.
    pub rng_seed: u64,
    pub bump: u8,
}

impl Seat {
    pub const EMPTY: Seat = Seat {
        kind: SeatKind::Empty,
        player: Pubkey::new_from_array([0; 32]),
        balance: 0,
        position: 0,
        in_jail: false,
        jail_turns: 0,
        bankrupt: false,
    };
}