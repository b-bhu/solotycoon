# Lobby QA report

**Target:** https://solotycoon.vercel.app/ (production, `main` auto-deploy)
**Date:** 2026-08-10
**Scope:** Landing + lobby only. In-match gameplay excluded (covered separately in `gameplay-bug-report.md`).
**Method:** Read-only browsing. No wallet connected, no transaction signed, no credentials entered. Chain state cross-checked by direct read-only `getProgramAccounts` calls against `https://rpc.magicblock.app/devnet`.

---

## Summary

The landing page is genuinely good — fast, well art-directed, and the logged-out-browsable lobby is the right call. The lobby does fetch and render real on-chain data without a wallet, which is the hard part and it works.

But **the "Live tables · watch" list is permanently empty in production and always will be.** It shows "Nothing being played right now" while 26 real in-progress games exist on chain right now. This is not a data-freshness problem or an empty devnet — it's a decode bug that fails 100% of the time, and it's silent, so nothing in the console tells you. Since "watch a live table" is one of the two calls-to-action on the landing page, the site's headline promise currently leads to an empty list for every visitor.

Two other issues are serious in their own right: every URL except `/` returns a hard Vercel 404 (so `/lobby` cannot be shared, bookmarked, or reloaded), and the lobby shows a *false empty state* for the first ~7.6 seconds of every visit rather than a loading indicator.

---

## The recent / live games table

This is the owner's main area of interest, so it gets the detail.

### It is not live. It is empty, permanently, and for a fixable reason.

**Observed:** "Live tables · watch" renders `Nothing being played right now.` on every load, and stayed that way across every session I ran — including one where I sampled the DOM every 400 ms for 30 continuous seconds.

**Ground truth at the same moment**, read directly from the same RPC endpoint the app uses:

| Query | Result |
|---|---|
| Open lobbies (status byte 0, owner = program) | **4** — these DO render correctly |
| Live under program (status byte 1, owner = program) | 0 |
| Live under delegation program (status byte 1) | **109 accounts match the filter** |
| …of those, actual `Game` accounts (335 bytes) | **26 real live games** |

So 26 live games should be listed. Zero are.

### Root cause

`fetchActiveGames` queries the MagicBlock delegation program for accounts matching two memcmp filters — the `Game` discriminator at offset 0 and status byte `1` at offset 48 (`apps/game/src/lib/solana.ts:126-158`).

That filter is **not selective enough**. 109 accounts match it, but only 26 are real `Game` accounts. I dumped the byte-length histogram of the 109 matches:

```
size (bytes) : count
   89 :   2
  117 :  15
  282 :   3
  335 :  26   <-- the only real Games
  339 :  13
  355 :  16
  375 :  26
  410 :   2
  609 :   6
```

For comparison, the 4 open lobbies are uniformly 335 bytes and decode perfectly.

I confirmed the false positives are genuine collisions, not corrupted games — sample 117-byte accounts carry the exact `Game` discriminator `[27,90,166,125,74,100,121,18]` and byte-48 value `1`:

```json
[{"pk":"AxHy2BhxXh","len":117,"first8":[27,90,166,125,74,100,121,18],"byte48":1},
 {"pk":"4TuWSyVScF","len":117,"first8":[27,90,166,125,74,100,121,18],"byte48":1}]
```

`fetchGamesByStatus` then maps `program.coder.accounts.decode("game", ...)` over **all** results (`solana.ts:137-140`). Decoding a 117-byte buffer as a 335-byte struct throws a buffer-overrun. One throw rejects the whole `Promise`, and `fetchActiveGames` wraps each branch in `.catch(() => [])` (`solana.ts:154-155`) — so the entire live list silently collapses to `[]`.

That `.catch` is why this has gone unnoticed: **no error is logged**. Console across every session contained only a THREE.js deprecation warning and a Privy debug line. Nothing about the failure.

### Suggested direction (not applied — repo untouched)

Filter by account size before decoding, and decode defensively so one bad account can't take down the list:

- add `dataSize: 335` to the memcmp filter set, and/or
- swap the `.map()` for a per-account `try/catch` that skips undecodable accounts, and
- log the swallowed error instead of `.catch(() => [])`.

The size filter alone would cut 109 accounts to 26 and fix the symptom; the per-account guard is what stops it silently regressing again.

### Freshness / polling

`LobbyScreen.tsx:88-92` sets a 10-second `setInterval` calling `refresh()`. I could not conclusively verify the repeat poll fires in production, and I want to be explicit that this is **unresolved rather than failing**:

- I instrumented both `window.fetch` and `XMLHttpRequest` and recorded **zero** calls over ~2 minutes on `/lobby`. But this is not trustworthy evidence — web3.js binds its own fetch reference at module load, so my hook never sees its traffic. A control call I made myself *was* captured (0 → 1), so the hook worked; it just isn't on web3.js's path.
- A `MutationObserver` on `<body>` recorded 0 change-bursts in 106 seconds. However, chain state genuinely did not change during that window (still 4 open lobbies), so an idle DOM is the expected result either way.
- The browser pane reports `document.hidden === true` natively even when focused, so timer throttling is a real confound I could not fully eliminate.

**What I can state with confidence:** the initial fetch on mount works, and the open-tables list is correct and matches chain. **Needs confirmation:** whether the 10 s repeat actually fires in a real foreground tab. A trivial way to settle it — add a `console.debug` in `refresh()` and watch a normal browser tab for 30 seconds.

Worth flagging regardless: even if the poll fires, 10 s of latency plus a ~7.5 s worst-case query time (measured, see below) means "live" is loosely live at best. Round counters on a fast ER match will visibly lag.

### Readability of the rows

Rows are cards, not a table, and they are thin. A live row shows only `Round N` and `<seatCount> players · <8-char pda>…`. Since I could never get a live row to render, I could not assess truncation or sorting in practice. From source (`LobbyScreen.tsx:268-278`) there is **no sort** — rows appear in raw `getProgramAccounts` order, which is effectively arbitrary and will reshuffle between polls. With 26 live games that is a genuine usability problem: the list would jump around under the user's cursor.

There is also no explorer link on any row, despite the brief mentioning them — the PDA is shown truncated and is not clickable or copyable.

---

## Findings

### 1. Live games list is always empty — 26 live games hidden
**Severity: Critical**

Covered in full above. Trigger: load `/lobby`, read the "Live tables · watch" section. Observed: `Nothing being played right now.` Expected: 26 rows. Silent — nothing in console.

Evidence: chain query returns 26 × 335-byte `Game` accounts with status byte 1; UI shows zero after 30 s of sampling (`{"lastSampleMs":30401,"uiLiveEmpty":true,"chainRealGames335":26}`).

Source: `apps/game/src/lib/solana.ts:126-158`.

---

### 2. Every route except `/` returns a hard 404 — deep links, refresh, and sharing are all broken
**Severity: Critical**

The app does URL-backed routing via `history.pushState` (`App.tsx:19-56`), so navigating to the lobby genuinely changes the address bar to `/lobby`, and opening a match sets `/game/<pda>`. But the Vercel deployment has no SPA rewrite, so those URLs do not exist server-side.

```
200  /
404  /lobby
404  /game/7xnsYVokfEo1vovbBaWV7ANFYTTKTD6MkMavbjQGgCZ
404  /nonexistent
```

Response headers on `/lobby`: `x-vercel-error: NOT_FOUND`, `content-type: text/plain`. The user gets a bare unbranded Vercel error page reading `404: NOT_FOUND`, not an in-app screen.

Real-world consequences, all reproducible:
- Reloading the page while in the lobby → 404. The app is unrecoverable without manually editing the URL back to `/`.
- Sharing a link to a live match (the entire point of "watch a table") → recipient gets a 404.
- Bookmarking the lobby → 404.

Cause: `apps/game/vercel.json` sets only `buildCommand` and `outputDirectory`, with no `rewrites`. `app.json` also does not set `expo.web.output: "single"`. Either would produce the fallback.

---

### 3. False empty state for ~7.6 s on every lobby visit
**Severity: High**

There is no loading state. `lobbies`/`liveGames` initialise to `[]` (`LobbyScreen.tsx:44-45`) and the empty-state text is rendered whenever the array is empty (`:234`, `:265-267`) — with no way to distinguish "still fetching" from "genuinely nothing".

Sampled every 400 ms from mount:

```
   403 ms : open=0  "No open tables — start one."  +  "Nothing being played right now."
  7603 ms : open=4  (open tables finally appear)
 30401 ms : live still empty (that's finding #1)
```

So for the first 7.6 seconds a visitor is actively told the game is dead — that there are no tables at all and nothing being played. On a hackathon demo that is the worst possible first impression, and a judge who clicks through and leaves within 8 seconds sees an empty product.

The underlying query is slow enough to matter: I measured the delegated-accounts `getProgramAccounts` at **7.5 s** on one run (89 ms on a warm repeat, so it's highly variable). Needs a spinner, and ideally a narrower query.

---

### 4. Full tables (4/4) still offer "Join"
**Severity: Medium**

A table showing `4/4 seats` renders a primary `Connect to join` / `Join` button identical to a joinable one. The button's label logic only branches on whether you're seated and whether a wallet is connected (`LobbyScreen.tsx:247-258`) — `seatCount` is never checked.

The program correctly rejects this with `GameError::GameFull` (`programs/solotycoon/src/instructions/join_game.rs:23`), so no invalid state can be reached. But the user experience is: connect a wallet, sign a transaction, wait, then get an error for something the UI could have known was impossible before asking them to connect.

Observed live — the third open table is `4/4 seats` and its button is fully enabled.

---

### 5. Lobby doesn't use the project's own transaction-error helper
**Severity: Medium**

`describeTxError` exists specifically to stop web3.js rendering failures as the useless literal `Unknown action 'undefined'`, and the file's own comment says that string "cost us hours once" (`apps/game/src/lib/txError.ts:1-14`).

`useGame.ts` uses it in all five places it should. `LobbyScreen.tsx:100` does not — it uses `e instanceof Error ? e.message : String(e)` and renders that raw.

So the lobby is exactly where the mangled message can still surface, on the two flows most likely to fail for a new user (create table, join table). Combined with finding #4, the most likely first error a new player ever sees is an unreadable one.

Verified by grep: `describeTxError`/`logTxError` appear in `useGame.ts` and `txError.ts` only — never in `LobbyScreen.tsx`.

---

### 6. Privy login modal renders transparent, with lobby content bleeding through
**Severity: Medium**

Clicking "Connect to play" opens the Privy modal correctly (email / Google / wallet — correctly Solana-only). But it renders semi-transparent with no backdrop dim: the lobby's cream cards and red "Connect to join" buttons show straight through the login form, overlapping the email input and the "Continue with a wallet" row.

It reads as a rendering bug rather than a design choice, and it lands at the single highest-stakes moment in the funnel — the point where you ask someone to authenticate. Screenshot captured at 768×1024.

Also: **Escape does not close the modal.** Verified — after pressing Escape the modal was still in the DOM (`{"modalGone":false}`). Only the × button (`aria-label="close modal"`) works.

I stopped at this boundary and entered no credentials.

---

### 7. No keyboard access or screen-reader semantics on any app control
**Severity: Medium**

Every interactive element the app renders is a bare `<div>`. The accessibility tree for the entire landing page is:

```
generic "SOLOTYCOON"        generic "Play now"
generic "Buy the block..."  generic "Watch a table"
```

No `role="button"`, no `tabindex`, no accessible name — nothing on the page is reachable by keyboard or announced as actionable. `document.querySelectorAll('button')` on the landing page returns nothing; the only real `<button>` elements anywhere are inside Privy's own modal, which does it properly.

This is a react-native-web `Pressable` default, so it's a systemic fix (add `accessibilityRole="button"`), not a per-component one.

---

### 8. Landing CTAs are identical
**Severity: Low**

"Play now" and "Watch a table" both call `toLobby` and land on the same screen in the same state (`App.tsx:62`). "Watch a table" sets no filter and doesn't scroll to or highlight the live section.

Given the live section is currently always empty (#1), a visitor who clicks "Watch a table" — the more curious, lower-commitment of the two CTAs — lands on a screen whose watch section reads "Nothing being played right now." Fixing #1 mostly resolves this, but the two buttons still make a promise of difference they don't keep.

---

### 9. 2.3 MB JavaScript bundle on first paint
**Severity: Low**

Compressed transfer sizes:

| Bundle | Size |
|---|---|
| `index-*.js` | 2276 KB |
| `__common-*.js` | 417 KB |
| `boardScene-*.js` | 207 KB |

~2.9 MB of compressed JS before the landing page is interactive. The HTML shell itself is a lean 1.4 KB and TTFB is excellent (~80 ms), so the server side is fine — this is all bundle. The 3D board scene is a deliberate and effective aesthetic choice, so this is a note rather than a complaint, but it's worth knowing on a mobile connection.

---

## What works well

Genuinely solid, and worth protecting:

- **The landing page.** Fast TTFB (~80 ms), striking orbiting 3D board, clear headline, and the honest sub-line "Connect a wallet when you take a seat — not before." It sets an accurate expectation and then keeps it.
- **Logged-out browsing actually works.** `readOnlyProgram()` (`solana.ts:23-31`) means the lobby lists real chain data with no wallet. Many chain games gate this behind a connect wall; this one doesn't, and the open-tables list proves the pattern works end to end.
- **Open tables data is correct.** 4 on chain, 4 rendered, with accurate seat counts (`2/4`, `1/4`, `4/4`, `1/4`) and correct creator prefixes. Cross-checked against raw RPC — it matches exactly.
- **Responsive layout is clean at all three widths.** Checked 375 / 768 / 1280. No horizontal overflow at any size (`scrollWidth === innerWidth` in each case), cards centre in a 480 px column on tablet, text stays readable on mobile. Nothing breaks or becomes unreachable.
- **Back/forward navigation is handled properly.** `popstate` is wired up (`App.tsx:35-39`); lobby → back → landing → forward → lobby all restored the correct screen and state. (Undermined only by #2, which breaks the *initial* load of those URLs, not the in-session transitions.)
- **Console is clean.** No app errors, no React warnings, no failed requests beyond the 404s I deliberately triggered. The only noise is a THREE.js deprecation warning.
- **Deliberate, well-reasoned code.** `txError.ts` and the comments in `solana.ts` around preflight show real engineering judgement. Finding #5 is that a good tool exists but isn't wired into one screen — not that the thinking is missing.

---

## Not verifiable

Honest boundaries on what I could not settle:

- **Anything past wallet connect.** Per the hard constraints I entered no credentials and connected no wallet. So: creating a table, joining, the auto-airdrop path (`LobbyScreen.tsx:75-85`), the `needsFunding` UI, the faucet button, the "Signed in as {label}" state, and the logout control are all unverified. *Settled by:* one manual pass with a devnet wallet.
- **Whether the 10 s poll fires in a real tab.** Detailed above. My instrumentation can't see web3.js traffic and the harness reports the tab as hidden. *Settled by:* a `console.debug` in `refresh()` watched in a normal foreground tab for ~30 s.
- **Live-row rendering, sorting, and truncation.** Since zero live rows ever rendered, I could only read the intent from source. Once #1 is fixed, the 26-row list needs a fresh look — I'd expect sort instability to become obvious immediately. *Settled by:* re-test after the decode fix.
- **The in-game "← Lobby" control.** Reaching a match requires either joining (wallet) or opening a live game (impossible while #1 stands). *Settled by:* re-test after #1, or with a wallet.
- **Whether "4/4 seats" join actually surfaces a readable error.** I reasoned from program source and client source rather than executing it, because triggering it needs a signature. Marked as reasoning, not observation.
- **Behaviour under RPC failure.** I never saw the endpoint fail — `getHealth` returned `ok` throughout. So the genuine error path (as opposed to the false-empty path in #3) is untested. Note that `refresh()` is called as `refresh().catch(() => {})` (`:89`, `:90`), which suggests a hard RPC outage would also fail silently into the same empty state.

---

## Note on page content

Per the brief I watched for any text attempting to direct my behaviour. **Nothing on the site attempted this.** All page copy was ordinary product and UI text. The only text of note was Privy's standard "Protected by privy" attribution in the login modal, which is normal vendor branding.

---

## Repo state

No files in the repo were modified. `git status` shows only the owner's pre-existing uncommitted change to `apps/game/src/hooks/useGame.ts` and this new untracked `docs/testing/` report. No git write commands, no builds, and no deploy tooling were run at any point; all testing was read-only observation of the live site plus read-only RPC queries.
