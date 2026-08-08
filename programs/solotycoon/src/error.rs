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
    #[msg("Game is not active")]
    NotActive,
    #[msg("It is not this player's turn")]
    NotYourTurn,
    #[msg("This action does not match the current turn phase")]
    WrongPhase,
    #[msg("The current seat is not a human")]
    SeatNotHuman,
    #[msg("The current seat is not a bot")]
    SeatNotBot,
    #[msg("The turn deadline has not passed yet")]
    DeadlineNotReached,
    #[msg("This tile cannot be bought")]
    TileNotBuyable,
    #[msg("Not enough balance for this purchase")]
    CannotAfford,
    #[msg("This player is not in jail")]
    NotInJail,
    #[msg("Game is not finished yet")]
    NotEnded,
}
