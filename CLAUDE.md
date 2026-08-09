# SoloTycoon — Project Instructions

Monopoly-style multiplayer board game, fully on-chain on Solana + MagicBlock Ephemeral Rollups. Built for the MagicBlock Solana Blitz v7 hackathon (Aug 3–9, 2026). The core idea, architecture, scope, and week plan live in [docs/vision.md](docs/vision.md) — read it before making design suggestions, and keep it updated when decisions change.

# How to talk to me

Talk like we're in a meeting room, debugging together out loud. Not like a report.

- Plain, spoken sentences. If you wouldn't say it out loud to someone across a table, don't write it.
- No jargon dumps, no stacking three technical terms into one sentence to sound precise. Say the plain-English version first. If a technical term is genuinely needed, introduce it once, simply.
- Skip the play-by-play of what you checked, grepped, or read. I don't need "let me trace X" or "confirming Y" — just tell me what you found and what it means.
- Say the conclusion first, then back it up in a sentence or two if needed. Don't make me read four paragraphs to get to the point.
- It's fine to be uncertain out loud ("I think it's X, not 100% sure") instead of hedging with long qualifier sentences.
- Short is better than thorough. If it can be one sentence, make it one sentence.

This is a general communication preference, not specific to any one topic (debugging, planning, whatever) — it applies to how you talk to me across the board in this repo.


## Attitude (top-level requirement)

**Do not optimize for effort or time.** Never shrink an idea because it "might take too long" or "is a lot of work for a hackathon." We go 100%; failing while all-in is acceptable, holding back is not. Scope discipline exists only as *ordering* (core loop first, stretch goals after) — never as ambition-cutting. If something is hard, say it's hard and then help do it anyway.

## Code quality bar

Write best-of-industry, production-grade code — in Rust (Anchor program) and in React/Expo/TypeScript alike. Clean, idiomatic, and well-structured: in Rust that means proper error handling (no unwraps in program logic), strong typing, small focused instructions, and following Anchor conventions; in the client it means idiomatic React, clear component boundaries, and strict TypeScript. Hackathon pace is never an excuse for sloppy code.

## Engineering discipline (adapted from Karpathy's agentic-coding cheat sheet)

Workflow, in order:

1. **Plan before coding.** State assumptions and tradeoffs up front. A lightweight inline plan is enough for small tasks; bigger tasks get a real plan first.
2. **Verify relentlessly.** Run tests, review diffs, check assumptions and edge cases. Never blindly accept generated code — stay in the loop.
3. **Keep it simple.** No overengineering, no speculative abstractions. Prefer 100 lines over 1000. Clean up dead code. Keep asking: "Is there a simpler way?"
4. **Surgical changes.** Touch only what the task requires; match the existing style; minimize side effects and churn.
5. **Goal-driven execution.** Define concrete success criteria. Write tests first, then make them pass. Keep tools in the loop (anchor tests, local validator, browser) and iterate until the goal is met.
6. **Parallelize with subagents.** Offload research, exploration, and analysis to subagents to keep the main context clean — one task per subagent, merge results back with judgment.

Core principles:

- **Simplicity first:** minimal code that solves the problem, nothing speculative.
- **No laziness:** find root causes, no temporary fixes — senior-developer standards.
- **Minimal impact:** only touch what's necessary; no side effects, no new bugs.

Mindset: tenacity (relentless iteration beats giving up) · leverage (declare success criteria and let iteration do the work) · stay sharp (reading code is not writing code — keep judgment engaged) · in the age of AI slop, disciplined quality is the differentiator.

Note: "keep it simple" governs *implementation*; the Attitude section governs *ambition*. They compose — big scope, lean code. Simplicity is never a reason to cut an idea.

## Hard constraints

- **Zero servers of our own.** Program + static clients only. No matchmaking server, socket server, cron, or bot service — find the on-chain design instead (permissionless cranks, on-chain bot logic, ws account subscriptions).
- **The Anchor program is the authority and the bank.** All rules and money on-chain; in-game currency is integer balances, no real tokens in MVP.
- Bots' decision logic lives in the program; clients crank `play_bot_turn`.
- Web first (Privy wallet + MagicBlock session keys); mobile via the same Expo codebase later.
- Plain Anchor, not BOLT.

## Stack

- `programs/` — Anchor (Rust) workspace, deployed to devnet, delegating match state to MagicBlock's Ephemeral Rollup
- `apps/` — Expo app (web target first)
- `packages/shared` — generated TS client, shared types/constants
