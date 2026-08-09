# SoloTycoon

**Monopoly, fully on-chain — every roll, rent payment, and bot decision is a Solana transaction, played at real-time speed on a [MagicBlock Ephemeral Rollup](https://docs.magicblock.gg).**

Built for the MagicBlock Solana Blitz v7 hackathon (Aug 2026).

- **Program (devnet):** `8haM9u3dYgHJMikBg1J5wbBquRTQecVvrtabMGPMqcES`
- Zero servers. A program + a static web client. Nothing else runs anywhere.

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
| Real-time sync | Every client subscribes to the game account over WebSocket; the validator pushes full state on every change |
| Matchmaking | Open lobbies are just accounts; clients list them with `getProgramAccounts` |
| Bot opponents | **Bot brains live in the program.** When it's a bot's turn, any player's client sends a permissionless `play_bot_turn` crank and the chain computes the move |
| AFK protection | Turn deadlines on-chain; anyone may `force_skip` an expired turn |
| Dice | Seeded xorshift remixed with clock entropy, isolated behind one function (VRF-swappable) |
| Wallet popups | **Session keys.** One signature at your first action authorizes a temporary key — scoped to this program, 2h expiry — that signs every roll, purchase and bot crank locally. A full match costs one prompt, not thirty |

A finished game can even be driven to completion by strangers cranking
`force_skip` — the match doesn't need its own players present.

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
  chain state.
- `design/` — the hand-built design source (board greybox + spec) the client
  implements.
- `scripts/smoke-er.ts` — live end-to-end test: plays a full bot match on the
  real devnet ER (138 transactions in ~31s) and verifies settlement.

## Run it

```bash
# prerequisites: rust + solana cli + anchor 1.1.x + node 24 + pnpm
pnpm install
anchor test                 # 20 tests: rules engine + LiteSVM integration
cd apps/game && pnpm web    # client on http://localhost:8081 (devnet)
```

Set `EXPO_PUBLIC_PRIVY_APP_ID` in `apps/game/.env` (see `.env.example`) to enable
login. The lobby and any match are fully browsable without connecting — a wallet
is only needed to take a seat.

```bash
pnpm smoke:er               # full live match on the devnet ER from the CLI
```

## Country boards

One on-chain economy, many worlds: a country theme rides in the game id, so
every client renders the same city's street names from one on-chain layout.
US ships today; Japan and India are built and parked behind a hidden picker.
