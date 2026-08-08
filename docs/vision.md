# SoloTycoon — Vision

> A Monopoly-style multiplayer board game that runs entirely on-chain — no game server, no backend, no cron jobs. Just a Solana program, MagicBlock's Ephemeral Rollups, and clients.

**Hackathon:** MagicBlock Solana Blitz v7 · Aug 3–9, 2026 (Mon–Sun)
**Team:** Bibhu · Claude
**Attitude:** Effort and time are not constraints. We give 100%. Failing while going all-in is acceptable; holding back is not.

---

## The one-liner

Play Monopoly against friends or on-chain bots — instant moves, zero gas, zero popups — with every rule, every dollar, and even the AI opponents' brains living on Solana.

## Why this game, why MagicBlock

Board games are the perfect showcase for Ephemeral Rollups:

- A match is a natural **session**: it starts, runs hot for 30–60 minutes, then settles. That is exactly the ER lifecycle — delegate the game account when the match starts, play gasless at ~10–50ms latency, commit the result back to Solana when it ends.
- Turn-based doesn't mean slow. The moments that sell the demo are real-time: dice resolving instantly, rent deducted the moment you land, every player's screen updating live. On base-layer Solana that's wallet-popup soup; on an ER it feels like a normal game.

## Core pillars (non-negotiable)

1. **Zero servers of our own.** We deploy a program and static clients. Nothing else. No matchmaking server, no socket server, no cron, no bot service. If a design needs a server, we find the on-chain design instead.
2. **The program is the authority — and the bank.** All rules, validation, and money live in the Anchor program. In-game currency is plain integer balances managed by game logic (no real tokens in the MVP).
3. **Bots are on-chain.** Computer players' decision logic is deterministic code inside the program. When it's a bot's turn, any connected human's client fires a permissionless `play_bot_turn` transaction and the chain computes the move. Our AI opponent has no server — it *is* the program.
4. **Frictionless to play.** Log in, pick a seat, play. No gas during the match (ER), no wallet popups during the match (session keys).
5. **Industry-grade code.** Clean, idiomatic, production-quality Rust in the program and React/Expo/TypeScript in the client. Hackathon pace is never an excuse for sloppy code.

## The game

- **Seats:** 2–4 per match. Any mix of humans and bots, minimum one human. One human + three bots = solo play (hence the name).
- **Rules (MVP):** classic Monopoly core loop — roll → move → buy unowned property or pay rent → collect salary passing GO → jail → last player solvent wins (or highest net worth at turn cap, so demos end).
- **Fairness:** dice come from MagicBlock's ephemeral VRF (fallback if it fights us: commit-reveal or slot-hash randomness, acceptable for a hackathon).
- **AFK protection:** every turn has an on-chain deadline; after it passes, anyone can crank `force_skip`. Other players' clients do this automatically. No player can freeze a match.

### In scope (MVP) → then stretch, in order

1. Lobby: create game, join seats, add bots, start (delegates to ER)
2. Core loop above, through bankruptcy and a winner, settled back to Solana
3. Chance / Community Chest cards
4. Houses & hotels (build rules)
5. Player-to-player trading (most fun, most UI — last)
6. Real-stakes buy-ins (real SOL/tokens) — post-hackathon idea only

## Architecture at a glance

```
┌─────────────── clients (no server anywhere) ───────────────┐
│  Web app (first) · Mobile via Expo (later, same codebase)  │
│  Privy embedded wallet (login/identity)                    │
│  MagicBlock session keys (popup-free in-match signing)     │
└──────────────┬─────────────────────────────────────────────┘
               │ Magic Router RPC (routes txs base ↔ ER)
   ┌───────────┴───────────┐            ┌────────────────────┐
   │ Solana (devnet)       │ delegate → │ Ephemeral Rollup   │
   │ Anchor program        │            │ gasless, ~10-50ms  │
   │ lobby / settlement    │ ← commit + │ live match state   │
   │                       │ undelegate │ ws push to clients │
   └───────────────────────┘            └────────────────────┘
```

- **Program:** Anchor (plain Anchor, not BOLT — one less framework to learn in a week). Match state lives in one game PDA: board ownership, player balances, positions, turn/deadline, RNG state.
- **Real-time sync:** clients subscribe to the game account on the ER validator via WebSocket. State pushes to all players in milliseconds.
- **Matchmaking:** open games are just accounts on devnet; clients list and join them.
- **Repo shape:** monorepo — `programs/` (Anchor workspace), `apps/` (Expo app, web target first, native targets later), `packages/shared` (generated TS client, constants, types).

## Wallet & identity (web-first)

- **Privy** embedded wallet: email/social login, wallet created invisibly. No extension required.
- **MagicBlock session keys** (`@magicblock-labs/gum-react-sdk`): scoped, expiring in-match signer so gameplay never pops a wallet prompt. Session keys complement the wallet — they don't replace it.
- Mobile (Expo iOS/Android) reuses the same codebase later; wallet flow there is a later problem, deliberately deferred.

## The week

| Day | Focus |
|-----|-------|
| Mon–Tue | Env setup (Rust, Solana, Anchor) · program skeleton: game account, lobby, seats · first tests |
| Wed | Core loop on ER: delegation, dice (VRF), move/buy/rent, turn deadlines, bot turns |
| Thu | Settlement + win condition end-to-end on devnet · start web client |
| Fri | Web client: lobby + live board, Privy login, session keys |
| Sat | Full playtest (humans + bots), polish, fix the ugly |
| Sun | Demo video, README, submission. Protect this day. |

Rule of the week: **a boring game that works beats a rich game that almost works.** Core loop playable end-to-end before any stretch item.

## How we work

- Decisions get made fast and recorded here or in future docs in this folder. This document is living; when reality disagrees with it, we update it.

## Open questions

- [ ] What are the five app ideas from the Blitz v7 tweet? Does one align with us? (Check the tweet, angle the pitch if so.)
- [ ] Ephemeral VRF integration effort — validate early Wednesday, fall back fast if it's a time sink.
- [ ] Turn cap / game length tuning so a demo match finishes in minutes, not hours.
- [ ] Privy free tier + Solana support specifics — verify before Friday.
