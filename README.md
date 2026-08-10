# SoloTycoon

**Four-player Monopoly, fully on-chain — play friends or program-run bots, with every roll, rent payment and bot decision a Solana transaction at real-time speed on a [MagicBlock Ephemeral Rollup](https://docs.magicblock.gg).**

Built for the MagicBlock Solana Blitz v7 hackathon (Aug 2026).

- **Program (devnet):** `8haM9u3dYgHJMikBg1J5wbBquRTQecVvrtabMGPMqcES`
  ([explorer](https://explorer.solana.com/address/8haM9u3dYgHJMikBg1J5wbBquRTQecVvrtabMGPMqcES?cluster=devnet))
- Zero servers. A program + a static web client. Nothing else runs anywhere.

## Who you play against

A table seats four. Fill it with people, with computer opponents, or mix them —
three friends and a bot, or one friend and two bots, whatever you have to hand.
Inviting someone is just sharing the table's URL: opening it shows the live
match, and while the game is still in the lobby a visitor can take a free seat
from that screen. Anyone can watch without connecting a wallet at all.

The bots aren't filler. Their decision logic lives **in the program**, so a
bot's move is computed by the chain and verifiable like any other — which is
also why a solo player gets three real opponents without a bot service running
anywhere.

## Why this exists

Board games are the perfect showcase for ephemeral rollups: a match is a natural
session — it starts, runs hot for half an hour, then settles. SoloTycoon delegates
one game account to the ER at start, plays the whole match gasless at ~50ms
latency, and commits the final state back to Solana as permanent history.

## The zero-server tricks

Everything a game backend normally does has an on-chain answer here:

| Server job | Our answer |
|---|---|
| Authoritative rules | The Anchor program is the referee **and the bank** — money is integer balances only the rules can move |
| Real-time multiplayer sync | Every client subscribes to the game account over WebSocket; the validator pushes full state to all players on every change, so the board stays in lockstep with nothing in the middle |
| Matchmaking | Open lobbies are just accounts; clients list them with `getProgramAccounts` |
| Bot opponents | **Bot brains live in the program.** When it's a bot's turn, any player's client sends a permissionless `play_bot_turn` crank and the chain computes the move |
| AFK protection | Turn deadlines on-chain; anyone may `force_skip` an expired turn, so one player going quiet never stalls the table |
| Dice | Seeded xorshift remixed with clock entropy, isolated behind one function (VRF-swappable) |
| Wallet popups | **Session keys.** One signature at your first action authorizes a temporary key — scoped to this program, 2h expiry — that signs every roll, purchase and bot crank locally. A full match costs one prompt, not thirty |
| Sound | Synthesized in the browser from oscillators and filtered noise — no audio files, no bytes added, nothing to license |

A finished game can even be driven to completion by strangers cranking
`force_skip` — the match doesn't need its own players present.

## What a match costs you

Two signatures, total. Creating a table is one. Bots are chosen locally in
the lobby and committed by the start transaction, so seating three of them,
starting the match and delegating it to the rollup all travel together as one
signature — five instructions, 437 of the 1232 available bytes. Everything
after that is signed by the session key: rolls, purchases, bot cranks, the
lot. No prompts mid-game.

## Official rules

The program implements the official rulebook: doubles roll again (three in a row
= jail), jail fine/bail/doubles escape, railroad rent 25/50/100/200, full-set
double rent, creditor inherits on bankruptcy, 30-round cap decided by net worth.
Trading, auctions, and mortgages are future work.

## Architecture

```
┌──────────── static web client (Expo / React Native Web) ────────────┐
│ Privy login (email · Google · Solana wallet) → embedded wallet      │
│ session keys · silent devnet airdrop · three.js Art Deco board      │
└──────────────┬──────────────────────────────────────────────────────┘
               │ transactions + account subscriptions
   ┌───────────┴───────────┐            ┌─────────────────────────┐
   │ Solana devnet         │ delegate → │ MagicBlock Ephemeral    │
   │ Anchor program        │            │ Rollup — gasless, ~50ms │
   │ lobby · settlement    │ ← commit + │ live match state        │
   │                       │ undelegate │                         │
   └───────────────────────┘            └─────────────────────────┘
```

- `programs/solotycoon` — Anchor program: lobby, full game rules engine
  ([logic.rs](programs/solotycoon/src/logic.rs) is pure functions with unit
  tests), MagicBlock delegation hooks.
- `apps/game` — Expo web client: screens → hooks → scene. The 3D board is a
  self-contained three.js module driven by a single `BoardView` derived from
  chain state. Owned tiles wear their owner's colour, rent flashes the tile
  and floats the amount, the active piece lifts, and a tapped tile opens an
  inspector explaining the rent actually in force. Every transaction it sends
  is listed with a link to the explorer — MagicBlock's for rollup
  transactions, Solana's for base-layer ones.
- `design/` — the hand-built design source (board greybox + spec) the client
  implements.
- `scripts/smoke-er.ts` — live end-to-end test: plays a full bot match on the
  real devnet ER (138 transactions in ~31s) and verifies settlement.

## Run it

```bash
# prerequisites: rust + solana cli + anchor 1.1.x + node 24 + pnpm
pnpm install
cargo test                  # 20 tests: rules engine + LiteSVM integration
cd apps/game && pnpm web    # client on http://localhost:8081 (devnet)
```

Set `EXPO_PUBLIC_PRIVY_APP_ID` in `apps/game/.env` (see `.env.example`) to enable
login. The lobby and any match are fully browsable without connecting — a wallet
is only needed to take a seat.

To play with someone else, open two browsers (or send the table URL to a
friend), take a seat in each, and start once both are seated.

```bash
pnpm smoke:er               # full live match on the devnet ER from the CLI
```

## Country boards

One on-chain economy, many worlds: a country theme rides in the game id, so
every client renders the same city's street names from one on-chain layout.
US ships today; Japan and India are built and parked behind a hidden picker.
