# The Bank — design + implementation spec

Status: proposed · Owner: TBD

## Why

Two reasons, one of them a real bug.

**1. Money is not conserved today.** `pay(game, payer, None, amount)` deletes money from
existence, and GO salary / Community Chest conjure it from nothing. Over a 30-round match
GO salary ($200/lap/player) massively outpaces the sinks (Income Tax $200, Luxury Tax $100,
Chance $50, jail fine $50). The result: everyone gets steadily richer, nobody goes bankrupt,
and matches coast to the round cap to be decided on net worth. **The missing bank is part of
why our games have no tension.**

**2. It is our pitch, and it is the one thing we don't show.** Our stated pillar is
"the program is the authority — *and the bank*." A player watching the screen currently sees
zero evidence of that. A visible bank balance that ticks on every payment is the cheapest
possible proof of the core architectural claim.

It also unblocks later work: auctions need a bank to sell into, mortgages need one to borrow
from, houses need one to buy from (and the classic 32-house / 12-hotel supply limit lives
there).

---

## Part 1 — On-chain

### State

Add one field to `Game` in `programs/solotycoon/src/state.rs`:

```rust
/// Money held by the bank. Every payment to `None` credits this; GO salary
/// and Chest payouts debit it. Free Parking pays it out as a jackpot.
pub bank: u64,
```

Seed it at game creation in `create_game.rs`. Suggested `BANK_STARTING_CASH = 10_000`
(enough that it never looks empty on screen, small enough that a Free Parking jackpot
feels earned rather than arbitrary).

> ⚠️ Adding a field changes the account size. The `Game` PDA uses `InitSpace`, so this is
> handled automatically for new games — but **existing devnet games will fail to decode**.
> Plan to redeploy under a fresh program ID, or accept that in-flight games break.

### Rules

**Money in.** Change `pay()` so the `None` branch credits the bank instead of voiding:

```rust
// in pay(), the payee == None case
game.bank = game.bank.saturating_add(actual_amount_paid);
```

Note it must credit the *actually collected* amount, not the requested amount — when a
player can't cover the debt and goes bankrupt, the bank receives only what they had.

**Money out.** GO salary and Chest payouts should debit the bank:

```rust
game.bank = game.bank.saturating_sub(amount);
```

**The bank never fails.** Official Monopoly rule: the bank never goes bankrupt. Use
`saturating_sub` so it floors at zero and a payout is never blocked. Do *not* add
logic that lets an empty bank refuse to pay — that's a rabbit hole with no gameplay upside.

### Free Parking jackpot

Free Parking is currently a dead tile — our own tile card literally reads
*"Nothing happens here."* Wire it to the bank pot:

```rust
TileKind::FreeParking => {
    // House rule, and the most-played one: the pot goes to whoever lands here.
    let pot = game.bank;
    game.bank = 0;
    game.seats[seat_idx].balance = game.seats[seat_idx].balance.saturating_add(pot);
}
```

Design note: paying out the *whole* pot is the classic rule and produces the best swing
moment. If playtesting shows it's too violent, pay out a fraction instead — but start
with the full pot.

Since the bank starts seeded at 10,000, consider whether Free Parking should only pay out
*collected* fees rather than the seed. Simplest version that still feels good: track the
seed separately, or just start the bank at 0 and let payouts run it negative-floored at
zero. **Recommend: start at 0, pot is purely collected money.** Cleaner mental model,
and the on-screen number then literally means "fees collected this game."

### Tests

Add to the `logic.rs` test module:

- `taxes_credit_the_bank` — pay a tax, assert `game.bank` increased by exactly that amount
- `go_salary_debits_the_bank` — pass GO, assert bank decreased by `GO_SALARY`
- `free_parking_pays_the_pot` — seed bank, land on 20, assert player got it and bank is 0
- `bank_never_blocks_a_payout` — empty bank, pass GO, assert player still receives salary
- `money_is_conserved` — the important one. Sum all seat balances + bank before and after
  a sequence of rolls; assert the total is unchanged.

---

## Part 2 — Client

### The bank card

**Where:** bottom-left, directly above the existing on-chain tx ledger. That corner is
currently the "proof it's real" corner — the ledger already lives there — and the bank
belongs in that same story. It's also the only quiet corner left; top-right is players,
top-left is the tile inspector, bottom-center is the action bar.

**Looks like:**

```
┌────────────────────────────┐
│  THE BANK                  │   ← label, uppercase, letterSpacing 1, color.muted
│  $2,340                    │   ← big number, color.gold, bold, ~22px
│  held by the program       │   ← caption, color.muted, small, italic
└────────────────────────────┘
```

Styling to match the existing card language — reuse the `TxLedger` / `PlayerCard` treatment:
`backgroundColor: color.paperPanel`, `borderRadius: radius.lg`, padding `spacing.md`.
Width ~200px so it lines up with the ledger beneath it. **No raw hex** — all values come
from `theme/paper.ts`.

**The number ticks.** When the bank value changes, animate the number counting to its new
value over ~400ms rather than snapping. Small thing, but it's what makes the card feel
alive rather than static — and it draws the eye exactly when money moves.

**Direction cue.** On change, briefly show a delta next to the number:
`+$200` in green when the bank collects, `−$200` in `color.primary` when it pays out.
Fade out after ~1s.

### Free Parking, on the board

This is the moment worth building. When someone lands on Free Parking and takes the pot:

1. The bank card's number drains to `$0` (the tick animation does the work)
2. The pot amount flies from the bank card to the winner's player card
3. The Free Parking tile flashes gold
4. Feed line: `🅿️ Vanderbilt hit the jackpot — $840 from the bank`

Even a simplified version (just the flash + the feed line) is worth it. This is the single
biggest swing in the game and it should feel like one.

### Feed lines

The feed should name the bank as a real counterparty, so money always has a visible
destination instead of vanishing:

- `Top Hat paid the bank $200 income tax`
- `Vanderbilt collected $200 salary from the bank`
- `🅿️ Vanderbilt hit the jackpot — $840 from the bank`

This also fixes a current misattribution: right now the feed prints bare
`Vanderbilt received $200` with no explanation, because it derives events from balance
diffs rather than knowing what happened.

---

## Also, while you're in here

Two live bugs visible on the current build, both in the player cards:

1. **Position shows `?`** — `board[seat.position].short` is returning undefined for some
   positions. Seen repeatedly on the "You" card. Real indexing bug, not cosmetic.
2. **Names disagree between panels** — the players list shows a raw pubkey
   (`AG9R…Zp4D`) while the event feed shows a themed name (`Top Hat`) for the *same
   player*, on screen simultaneously. The panel uses `boardView.seats[i].name`, the feed
   uses `seatLabel()`; they need to agree on one source.

---

## Build order

1. `bank` field + `pay()` conservation + GO/Chest debit + tests ← the economic fix
2. Free Parking jackpot + tests
3. Bank card, static
4. Tick animation + delta cue
5. Free Parking board moment
6. Feed lines naming the bank

Steps 1–2 are the ones that change how the game *plays*. Steps 3–6 are what make it visible.
