//! The rules engine: pure functions over `Game`. Instructions are thin
//! wrappers that validate accounts/signers and call into here, which keeps
//! every Monopoly rule unit-testable without a chain.

use anchor_lang::prelude::*;

use crate::constants::*;
use crate::error::GameError;
use crate::state::{Game, GameStatus, TurnPhase};

/// xorshift64 — deterministic, seeded at game creation, remixed with clock
/// entropy each roll. Isolated here so MagicBlock's ephemeral VRF can replace
/// it by swapping this one function's caller.
pub fn rng_next(game: &mut Game, entropy: u64) -> u64 {
    let mut x = game.rng_seed ^ entropy;
    if x == 0 {
        x = 0x9E37_79B9_7F4A_7C15; // xorshift must never be zero
    }
    x ^= x << 13;
    x ^= x >> 7;
    x ^= x << 17;
    game.rng_seed = x;
    x
}

/// Roll two dice.
pub fn roll(game: &mut Game, entropy: u64) -> (u8, u8) {
    let r = rng_next(game, entropy);
    ((r % 6) as u8 + 1, ((r >> 8) % 6) as u8 + 1)
}

/// Only these kinds participate in ownership groups; special tiles share
/// group 0 with the brown set and must never be counted.
fn ownable(kind: TileKind) -> bool {
    matches!(kind, TileKind::Property | TileKind::Railroad | TileKind::Utility)
}

/// How many tiles of `group` exist on the board (compile-time data).
fn group_size(group: u8) -> u64 {
    BOARD.iter().filter(|t| ownable(t.kind) && t.group == group).count() as u64
}

/// How many tiles of `group` this seat owns.
fn owned_in_group(game: &Game, seat: u8, group: u8) -> u64 {
    (0..BOARD_SIZE)
        .filter(|&i| ownable(BOARD[i].kind) && BOARD[i].group == group && game.board[i].owner == seat)
        .count() as u64
}

/// Rent owed for landing on `tile_idx` (must be owned).
pub fn rent_for(game: &Game, tile_idx: usize) -> u64 {
    let def = &BOARD[tile_idx];
    let owner = game.board[tile_idx].owner;
    match def.kind {
        TileKind::Property => {
            // Full color set doubles rent (houses are a stretch goal).
            if owned_in_group(game, owner, def.group) == group_size(def.group) {
                def.rent.saturating_mul(2)
            } else {
                def.rent
            }
        }
        TileKind::Railroad => {
            // Official schedule doubles per railroad owned: 25/50/100/200.
            let owned = owned_in_group(game, owner, def.group);
            RAILROAD_RENT_PER.saturating_mul(1u64 << (owned.saturating_sub(1)))
        }
        TileKind::Utility => {
            let dice_total = (game.last_roll[0] + game.last_roll[1]) as u64;
            let mult = if owned_in_group(game, owner, def.group) >= 2 {
                UTILITY_MULT_BOTH
            } else {
                UTILITY_MULT_ONE
            };
            dice_total.saturating_mul(mult)
        }
        _ => 0,
    }
}

/// Cash + face value of owned tiles. Used to pick a winner at the round cap.
pub fn net_worth(game: &Game, seat: u8) -> u64 {
    let property_value: u64 = (0..BOARD_SIZE)
        .filter(|&i| game.board[i].owner == seat)
        .map(|i| BOARD[i].price)
        .sum();
    game.seats[seat as usize].balance.saturating_add(property_value)
}

/// Move `amount` from `payer` to `payee` (or the bank if `None`). If the payer
/// can't cover it, they hand over everything, go bankrupt, and their
/// properties return to the bank.
pub fn pay(game: &mut Game, payer: usize, payee: Option<usize>, amount: u64) {
    let balance = game.seats[payer].balance;
    if balance >= amount {
        game.seats[payer].balance = balance - amount;
        if let Some(p) = payee {
            game.seats[p].balance = game.seats[p].balance.saturating_add(amount);
        }
    } else {
        game.seats[payer].balance = 0;
        game.seats[payer].bankrupt = true;
        if let Some(p) = payee {
            game.seats[p].balance = game.seats[p].balance.saturating_add(balance);
        }
        // Official rule: a player-creditor inherits the bankrupt player's
        // properties; debts to the bank return them to the market.
        let heir = payee.map(|p| p as u8).unwrap_or(UNOWNED);
        for tile in game.board.iter_mut() {
            if tile.owner == payer as u8 {
                tile.owner = heir;
                if heir == UNOWNED {
                    tile.level = 0;
                }
            }
        }
    }
}

/// Buy the tile under the seat's feet. Shared by the human instruction and
/// the bot brain.
pub fn try_buy(game: &mut Game, seat_idx: usize) -> Result<()> {
    let tile_idx = game.seats[seat_idx].position as usize;
    let def = &BOARD[tile_idx];
    let buyable = matches!(def.kind, TileKind::Property | TileKind::Railroad | TileKind::Utility);
    require!(buyable, GameError::TileNotBuyable);
    require!(game.board[tile_idx].owner == UNOWNED, GameError::TileNotBuyable);
    require!(game.seats[seat_idx].balance >= def.price, GameError::CannotAfford);

    game.seats[seat_idx].balance -= def.price;
    game.board[tile_idx].owner = seat_idx as u8;
    Ok(())
}

/// Hand the turn to the next living seat; detect game over (last player
/// standing, or round cap reached → highest net worth wins).
pub fn advance_turn(game: &mut Game, now: i64) {
    let seat_count = game.seat_count as usize;
    let alive: Vec<usize> = (0..seat_count).filter(|&i| !game.seats[i].bankrupt).collect();

    if alive.len() <= 1 {
        game.status = GameStatus::Ended;
        game.winner = alive.first().map(|&i| i as u8).unwrap_or(game.turn);
        return;
    }

    let mut next = (game.turn as usize + 1) % seat_count;
    while game.seats[next].bankrupt {
        next = (next + 1) % seat_count;
    }
    if next <= game.turn as usize {
        game.round += 1;
    }

    if game.round >= MAX_ROUNDS {
        game.status = GameStatus::Ended;
        game.winner = alive
            .iter()
            .copied()
            .max_by_key(|&i| net_worth(game, i as u8))
            .unwrap_or(0) as u8;
        return;
    }

    game.turn = next as u8;
    game.phase = TurnPhase::AwaitingRoll;
    game.doubles_count = 0;
    game.turn_deadline = now + TURN_SECONDS;
}

/// Close out a resolved action: doubles earn the same player another roll
/// (official rule), everything else passes the turn. Called after a roll's
/// landing fully resolves and after a buy decision resolves.
pub fn finish_action(game: &mut Game, now: i64) {
    let seat = &game.seats[game.turn as usize];
    let rolled_doubles = game.last_roll[0] == game.last_roll[1];
    if game.status == GameStatus::Active
        && !seat.bankrupt
        && !seat.in_jail
        && game.doubles_count > 0
        && rolled_doubles
    {
        game.phase = TurnPhase::AwaitingRoll;
        game.turn_deadline = now + TURN_SECONDS;
    } else {
        advance_turn(game, now);
    }
}

/// Run one full roll for the current seat: jail rules, movement, GO salary,
/// and landing resolution. Humans landing on an affordable unowned tile get
/// a pending buy decision; bots decide inline and the turn always resolves.
pub fn execute_roll(game: &mut Game, now: i64, d1: u8, d2: u8, is_bot: bool) -> Result<()> {
    let seat_idx = game.turn as usize;
    game.last_roll = [d1, d2];
    let is_doubles = d1 == d2;

    // Jail: doubles walk free (but earn no extra roll); the third failed try
    // auto-pays the fine.
    if game.seats[seat_idx].in_jail {
        if is_doubles {
            game.seats[seat_idx].in_jail = false;
            game.seats[seat_idx].jail_turns = 0;
        } else {
            game.seats[seat_idx].jail_turns += 1;
            if game.seats[seat_idx].jail_turns >= MAX_JAIL_TURNS {
                pay(game, seat_idx, None, JAIL_FINE);
                if game.seats[seat_idx].bankrupt {
                    advance_turn(game, now);
                    return Ok(());
                }
                game.seats[seat_idx].in_jail = false;
                game.seats[seat_idx].jail_turns = 0;
            } else {
                advance_turn(game, now);
                return Ok(());
            }
        }
    } else if is_doubles {
        // Official "speeding" rule: third consecutive doubles → straight to
        // jail, turn over, no movement.
        game.doubles_count += 1;
        if game.doubles_count >= 3 {
            game.seats[seat_idx].position = JAIL_POSITION;
            game.seats[seat_idx].in_jail = true;
            game.seats[seat_idx].jail_turns = 0;
            advance_turn(game, now);
            return Ok(());
        }
    }

    // Movement. (MVP rule: doubles grant no extra roll — only a jailbreak.)
    let old_pos = game.seats[seat_idx].position;
    let new_pos = (old_pos + d1 + d2) % BOARD_SIZE as u8;
    if new_pos < old_pos {
        game.seats[seat_idx].balance = game.seats[seat_idx].balance.saturating_add(GO_SALARY);
    }
    game.seats[seat_idx].position = new_pos;

    // Landing resolution.
    let tile_idx = new_pos as usize;
    match BOARD[tile_idx].kind {
        TileKind::Go | TileKind::JailVisit | TileKind::FreeParking => {}
        TileKind::GoToJail => {
            game.seats[seat_idx].position = JAIL_POSITION;
            game.seats[seat_idx].in_jail = true;
            game.seats[seat_idx].jail_turns = 0;
        }
        TileKind::Tax => pay(game, seat_idx, None, BOARD[tile_idx].price),
        TileKind::Chance => pay(game, seat_idx, None, CHANCE_FEE),
        TileKind::Chest => {
            game.seats[seat_idx].balance = game.seats[seat_idx].balance.saturating_add(CHEST_BONUS);
        }
        TileKind::Property | TileKind::Railroad | TileKind::Utility => {
            let owner = game.board[tile_idx].owner;
            if owner == UNOWNED {
                let price = BOARD[tile_idx].price;
                let balance = game.seats[seat_idx].balance;
                if is_bot {
                    // Bot brain: buy when it keeps a safety reserve.
                    if balance >= price.saturating_add(BOT_CASH_RESERVE) {
                        try_buy(game, seat_idx)?;
                    }
                } else if balance >= price {
                    // Human gets a decision; the turn pauses here.
                    game.phase = TurnPhase::AwaitingBuyDecision;
                    game.turn_deadline = now + TURN_SECONDS;
                    return Ok(());
                }
            } else if owner as usize != seat_idx {
                let rent = rent_for(game, tile_idx);
                pay(game, seat_idx, Some(owner as usize), rent);
            }
        }
    }

    finish_action(game, now);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::state::{Seat, SeatKind};

    fn test_game(seats: u8) -> Game {
        let mut game = Game {
            game_id: 1,
            creator: Pubkey::default(),
            status: GameStatus::Active,
            seats: [Seat::EMPTY; MAX_SEATS],
            seat_count: seats,
            board: [crate::state::Tile { owner: UNOWNED, level: 0 }; BOARD_SIZE],
            turn: 0,
            phase: TurnPhase::AwaitingRoll,
            round: 0,
            turn_deadline: 0,
            doubles_count: 0,
            last_roll: [0, 0],
            winner: 0,
            rng_seed: 42,
            bump: 255,
        };
        for i in 0..seats as usize {
            game.seats[i] = Seat {
                kind: SeatKind::Bot,
                player: Pubkey::default(),
                balance: STARTING_CASH,
                position: 0,
                in_jail: false,
                jail_turns: 0,
                bankrupt: false,
            };
        }
        game
    }

    #[test]
    fn passing_go_pays_salary() {
        let mut game = test_game(2);
        game.seats[0].position = 38;
        execute_roll(&mut game, 0, 2, 3, true).unwrap(); // 38 + 5 = 3 (wrapped)
        assert_eq!(game.seats[0].position, 3);
        assert!(game.seats[0].balance >= STARTING_CASH + GO_SALARY - 60); // may have bought tile 3
    }

    #[test]
    fn full_group_doubles_rent() {
        let mut game = test_game(2);
        game.board[1].owner = 1; // Mediterranean
        assert_eq!(rent_for(&game, 1), 2);
        game.board[3].owner = 1; // Baltic completes the brown set
        assert_eq!(rent_for(&game, 1), 4);
    }

    #[test]
    fn railroad_rent_follows_official_schedule() {
        let mut game = test_game(2);
        game.board[5].owner = 1;
        assert_eq!(rent_for(&game, 5), 25);
        game.board[15].owner = 1;
        assert_eq!(rent_for(&game, 5), 50);
        game.board[25].owner = 1;
        assert_eq!(rent_for(&game, 5), 100);
        game.board[35].owner = 1;
        assert_eq!(rent_for(&game, 5), 200);
    }

    #[test]
    fn bankruptcy_creditor_inherits_properties() {
        let mut game = test_game(2);
        game.seats[0].balance = 10;
        game.board[1].owner = 0;
        pay(&mut game, 0, Some(1), 500);
        assert!(game.seats[0].bankrupt);
        assert_eq!(game.seats[0].balance, 0);
        assert_eq!(game.seats[1].balance, STARTING_CASH + 10);
        assert_eq!(game.board[1].owner, 1); // official: creditor inherits
    }

    #[test]
    fn bankruptcy_to_bank_frees_properties() {
        let mut game = test_game(2);
        game.seats[0].balance = 10;
        game.board[1].owner = 0;
        pay(&mut game, 0, None, 500);
        assert!(game.seats[0].bankrupt);
        assert_eq!(game.board[1].owner, UNOWNED);
    }

    #[test]
    fn doubles_grant_extra_roll() {
        let mut game = test_game(2);
        // 2+2 from GO lands on Income Tax (4): pay 200, then roll again.
        execute_roll(&mut game, 0, 2, 2, true).unwrap();
        assert_eq!(game.turn, 0, "doubles keep the turn");
        assert_eq!(game.phase, TurnPhase::AwaitingRoll);
        assert_eq!(game.doubles_count, 1);
        assert_eq!(game.seats[0].balance, STARTING_CASH - 200);
    }

    #[test]
    fn third_consecutive_doubles_is_jail() {
        let mut game = test_game(2);
        game.doubles_count = 2;
        let pos_before = game.seats[0].position;
        execute_roll(&mut game, 0, 1, 1, true).unwrap();
        assert!(game.seats[0].in_jail);
        assert_eq!(game.seats[0].position, JAIL_POSITION);
        assert_eq!(game.turn, 1, "speeding ends the turn");
        // No movement happened before jailing.
        assert_ne!(game.seats[0].position, pos_before + 2);
    }

    #[test]
    fn jail_escape_doubles_grant_no_extra_roll() {
        let mut game = test_game(2);
        game.seats[0].in_jail = true;
        game.seats[0].position = JAIL_POSITION;
        execute_roll(&mut game, 0, 3, 3, true).unwrap();
        assert!(!game.seats[0].in_jail);
        assert_eq!(game.seats[0].position, JAIL_POSITION + 6);
        assert_eq!(game.turn, 1, "escape doubles do not earn a re-roll");
    }

    #[test]
    fn advance_skips_bankrupt_and_detects_last_standing() {
        let mut game = test_game(3);
        game.seats[1].bankrupt = true;
        advance_turn(&mut game, 0);
        assert_eq!(game.turn, 2); // seat 1 skipped
        game.seats[2].bankrupt = true;
        advance_turn(&mut game, 0);
        assert_eq!(game.status, GameStatus::Ended);
        assert_eq!(game.winner, 0);
    }

    #[test]
    fn round_cap_picks_richest() {
        let mut game = test_game(2);
        game.round = MAX_ROUNDS - 1;
        game.turn = 1; // advancing wraps to seat 0 → round increments to cap
        game.seats[1].balance = 9_000;
        advance_turn(&mut game, 0);
        assert_eq!(game.status, GameStatus::Ended);
        assert_eq!(game.winner, 1);
    }

    #[test]
    fn third_jail_turn_auto_pays_fine_and_moves() {
        let mut game = test_game(2);
        game.seats[0].in_jail = true;
        game.seats[0].jail_turns = 2;
        game.seats[0].position = JAIL_POSITION;
        // 4+6 lands on Free Parking (20): no side effects to muddy the math.
        execute_roll(&mut game, 0, 4, 6, true).unwrap();
        assert!(!game.seats[0].in_jail);
        assert_eq!(game.seats[0].position, JAIL_POSITION + 10);
        assert_eq!(game.seats[0].balance, STARTING_CASH - JAIL_FINE);
    }
}
