pub const MAX_SEATS: usize = 4;
pub const BOARD_SIZE: usize = 40;
/// Sentinel for `Tile.owner` — u8::MAX means nobody owns it.
pub const UNOWNED: u8 = u8::MAX;
pub const STARTING_CASH: u64 = 1_500;
pub const MAX_ROUNDS: u16 = 30;
/// Seconds a player gets per turn before anyone may force-skip them.
pub const TURN_SECONDS: i64 = 45;

pub const GO_SALARY: u64 = 200;
pub const JAIL_FINE: u64 = 50;
pub const JAIL_POSITION: u8 = 10;
/// Turns a player can wait in jail before the fine is auto-paid.
pub const MAX_JAIL_TURNS: u8 = 3;
/// MVP stand-ins for the card decks: Chance fines you, Community Chest pays you.
pub const CHANCE_FEE: u64 = 50;
pub const CHEST_BONUS: u64 = 50;
/// Bots buy a property only if the purchase leaves them at least this much cash.
pub const BOT_CASH_RESERVE: u64 = 50;
/// Rent per railroad owned (25 / 50 / 75 / 100 for 1-4 railroads).
pub const RAILROAD_RENT_PER: u64 = 25;
/// Utility rent = dice total × this multiplier (one owned / both owned).
pub const UTILITY_MULT_ONE: u64 = 4;
pub const UTILITY_MULT_BOTH: u64 = 10;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum TileKind {
    Go,
    Property,
    Railroad,
    Utility,
    Chance,
    Chest,
    Tax,
    JailVisit,
    FreeParking,
    GoToJail,
}

/// Static definition of one board tile. Names live client-side; the chain
/// only needs the economics. `group` clusters properties for the
/// full-set-doubles-rent rule (0-7 colors, 8 railroads, 9 utilities).
pub struct TileDef {
    pub kind: TileKind,
    pub price: u64,
    pub rent: u64,
    pub group: u8,
}

const fn tile(kind: TileKind, price: u64, rent: u64, group: u8) -> TileDef {
    TileDef { kind, price, rent, group }
}

/// Classic US Monopoly layout, index 0 = GO, clockwise.
pub static BOARD: [TileDef; BOARD_SIZE] = [
    tile(TileKind::Go, 0, 0, 0),            // 0  GO
    tile(TileKind::Property, 60, 2, 0),     // 1  Mediterranean Ave
    tile(TileKind::Chest, 0, 0, 0),         // 2  Community Chest
    tile(TileKind::Property, 60, 4, 0),     // 3  Baltic Ave
    tile(TileKind::Tax, 200, 0, 0),         // 4  Income Tax
    tile(TileKind::Railroad, 200, 0, 8),    // 5  Reading Railroad
    tile(TileKind::Property, 100, 6, 1),    // 6  Oriental Ave
    tile(TileKind::Chance, 0, 0, 0),        // 7  Chance
    tile(TileKind::Property, 100, 6, 1),    // 8  Vermont Ave
    tile(TileKind::Property, 120, 8, 1),    // 9  Connecticut Ave
    tile(TileKind::JailVisit, 0, 0, 0),     // 10 Jail / Just Visiting
    tile(TileKind::Property, 140, 10, 2),   // 11 St. Charles Place
    tile(TileKind::Utility, 150, 0, 9),     // 12 Electric Company
    tile(TileKind::Property, 140, 10, 2),   // 13 States Ave
    tile(TileKind::Property, 160, 12, 2),   // 14 Virginia Ave
    tile(TileKind::Railroad, 200, 0, 8),    // 15 Pennsylvania Railroad
    tile(TileKind::Property, 180, 14, 3),   // 16 St. James Place
    tile(TileKind::Chest, 0, 0, 0),         // 17 Community Chest
    tile(TileKind::Property, 180, 14, 3),   // 18 Tennessee Ave
    tile(TileKind::Property, 200, 16, 3),   // 19 New York Ave
    tile(TileKind::FreeParking, 0, 0, 0),   // 20 Free Parking
    tile(TileKind::Property, 220, 18, 4),   // 21 Kentucky Ave
    tile(TileKind::Chance, 0, 0, 0),        // 22 Chance
    tile(TileKind::Property, 220, 18, 4),   // 23 Indiana Ave
    tile(TileKind::Property, 240, 20, 4),   // 24 Illinois Ave
    tile(TileKind::Railroad, 200, 0, 8),    // 25 B&O Railroad
    tile(TileKind::Property, 260, 22, 5),   // 26 Atlantic Ave
    tile(TileKind::Property, 260, 22, 5),   // 27 Ventnor Ave
    tile(TileKind::Utility, 150, 0, 9),     // 28 Water Works
    tile(TileKind::Property, 280, 24, 5),   // 29 Marvin Gardens
    tile(TileKind::GoToJail, 0, 0, 0),      // 30 Go To Jail
    tile(TileKind::Property, 300, 26, 6),   // 31 Pacific Ave
    tile(TileKind::Property, 300, 26, 6),   // 32 North Carolina Ave
    tile(TileKind::Chest, 0, 0, 0),         // 33 Community Chest
    tile(TileKind::Property, 320, 28, 6),   // 34 Pennsylvania Ave
    tile(TileKind::Railroad, 200, 0, 8),    // 35 Short Line Railroad
    tile(TileKind::Chance, 0, 0, 0),        // 36 Chance
    tile(TileKind::Property, 350, 35, 7),   // 37 Park Place
    tile(TileKind::Tax, 100, 0, 0),         // 38 Luxury Tax
    tile(TileKind::Property, 400, 50, 7),   // 39 Boardwalk
];
