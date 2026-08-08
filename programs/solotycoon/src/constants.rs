pub const MAX_SEATS: usize = 4;
pub const BOARD_SIZE: usize = 40;
/// Sentinel for `Tile.owner` — u8::MAX means nobody owns it.
pub const UNOWNED: u8 = u8::MAX;
pub const STARTING_CASH: u64 = 1_500;
pub const MAX_ROUNDS: u16 = 30;
/// Seconds a player gets per turn before anyone may force-skip them.
pub const TURN_SECONDS: i64 = 45;