use anchor_lang::prelude::*;

#[error_code]
pub enum GameError {
    #[msg("Game is not in the lobby phase")]
    NotInLobby,
    #[msg("Game is already full")]
    GameFull,
    #[msg("This seat action is not allowed")]
    InvalidSeat,
    #[msg("This player already has a seat in this game")]
    AlreadySeated,
    #[msg("Only the game creator can do this")]
    NotCreator,
    #[msg("Need at least 2 seats filled to start")]
    NotEnoughPlayers,
}