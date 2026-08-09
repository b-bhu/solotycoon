# The Banker — in-game voice script

Every event below is a real branch in `programs/solotycoon/src/logic.rs`. Nothing
here fires on something the program can't actually do.

Generate once with the xAI TTS API, ship the MP3s as static assets in
`public/audio/banker/`. No runtime API call, no key in the browser, no server —
which keeps the "zero servers of our own" constraint intact.

---

## Who he is

A house banker who has watched this table for forty years. Dry, unhurried,
faintly amused. He is not a commentator and not a hype man — he is the person
who counts the money and has seen you lose before.

**He is right about the money and neutral about the people.** He never picks a
favourite, never insults a player, never celebrates a loss. The comedy is in
the understatement.

### Rules

- **Short.** Most lines under eight words. He is not filling air.
- **He speaks on roughly 30% of turns.** Silence is what makes a line land; a
  banker who narrates everything becomes a screen reader you want to mute.
- **Never states what the screen already shows.** The number is on the tile.
  He says what it *means*.
- **Never uses a player's name twice in a row.** Cheapest way to sound canned.

### Priority when several fire at once

Only ever play ONE line per turn. Highest priority wins:

1. Bankruptcy / game over
2. Jail (sent, escaped, third-doubles)
3. Rent on a full set, or any payment over $150
4. Purchase of a dark blue / green tile
5. Passing GO, ordinary rent, ordinary purchase
6. Everything else — stay silent

---

## Event lines

Each event needs 4–6 variations. `{p}` = player name, `{n}` = amount,
`{tile}` = tile name. Tags are xAI performance directives.

### `roll_ordinary` — a plain roll *(use sparingly, ~10% of rolls)*
```
Seven. [pause] The people's number.
Nine.
Let's see where that lands you.
[chuckle] Bold.
```

### `pass_go` — crossed GO, +$200
```
Two hundred. [pause] Don't spend it all here.
Round the corner. Two hundred.
The bank pays. <soft>Reluctantly.</soft>
Salary day, {p}.
```

### `buy_property` — bought an unowned tile
```
{tile}. Sold.
That's yours now. [pause] Congratulations, I think.
Signed. Sealed. [chuckle] Expensive.
Deeds change hands.
```

### `buy_premium` — bought a dark blue or green tile
```
{tile}. [pause] Now that is a purchase.
Well. Somebody came to play.
<build-intensity>{tile}.</build-intensity> The good side of the board.
Four hundred well spent. Probably.
```

### `declined_buy` — passed on an unowned tile
```
Passed. [pause] We'll see.
Not today, then.
[sigh] Someone else will take it.
Noted.
```

### `pay_rent` — landed on an owned tile
```
That'll be {n} to {p}.
Rent. [pause] Pay the man.
{n}. Straight across.
Occupied, I'm afraid.
```

### `pay_rent_full_set` — rent doubled by a full colour group
```
Full set. [pause] Double rent.
Ah. [chuckle] They own the whole colour.
{n}. That's the monopoly working.
<soft>This is why we buy in threes.</soft>
```

### `pay_rent_heavy` — rent over $150
```
{n}. [inhale] That will leave a mark.
Oh dear.
{n}. [pause] To one player. In one roll.
That's a bad landing.
```

### `railroad_rent` — rent on a railroad
```
The railroads are paying today.
{n}. [pause] They own the line.
Track fare.
```

### `utility_rent` — dice-multiplied rent
```
Dice times ten. [chuckle] Unlucky.
The meter's running.
{n}. Metered, not fixed.
```

### `tax` — Income or Luxury Tax
```
Tax. [pause] Nothing personal.
The bank takes {n}.
{n} to the house.
<soft>Everyone pays eventually.</soft>
```

### `chance` — Chance, −$50
```
Chance. [pause] Rarely good.
Fifty. Away it goes.
[sigh] The cards are not your friend.
```

### `chest` — Community Chest, +$50
```
Fifty, in your favour.
The chest is kind today.
[chuckle] Found money.
```

### `go_to_jail` — landed on Go To Jail
```
Straight to jail. [pause] No salary.
[chuckle] Off you go.
Do not pass GO. You know the rest.
That's a shame.
```

### `jail_doubles` — third consecutive doubles → jail
```
Three doubles. [pause] That's speeding.
[chuckle] Too fast, {p}. Jail.
The dice were too kind. Now they aren't.
```

### `jail_escape` — rolled doubles to walk free
```
Doubles. [pause] You're out.
Free. [chuckle] This time.
The gate opens.
```

### `jail_fine` — third turn held, fine auto-paid
```
Fifty, and out you go.
Time's up. [pause] The bank takes its fine.
Three turns. That's the limit.
```

### `low_balance` — balance drops under $200
```
[pause] Careful now.
That's getting thin.
<soft>Watch your cash, {p}.</soft>
```

### `bankrupt` — a player is wiped out
```
{p} is out. [pause] It happens.
Bankrupt. <soft>The deeds change hands.</soft>
[sigh] And then there were three.
That's the game for {p}.
```

### `game_over_last_standing`
```
Last one standing. [pause] {p} takes the table.
It's over. {p} owns everything that matters.
<build-intensity>{p} wins.</build-intensity>
```

### `game_over_rounds` — round cap, highest net worth wins
```
Thirty rounds. [pause] {p} counts the most.
Time. And the richest is {p}.
The books close. {p} is ahead.
```

### `force_skip` — turn timer ran out
```
[pause] Too slow. Next.
The clock doesn't wait.
Skipped.
```

### `turn_start_you` — the local player's turn *(quiet, occasional)*
```
Your roll.
{p}. [pause] Go on.
You're up.
```

---

## Sound effects — NOT voice

These come from a sound library, not TTS. All CC0 on
[freesound.org](https://freesound.org) or Kenney's audio packs.

| Cue | Search for | Notes |
|-----|-----------|-------|
| Dice throw | "dice roll wood" | Rattle + two landings, ~1.2s |
| Dice settle | "dice land single" | Short, per die |
| Token hop | "soft thud light" | Very short, plays per tile — must not annoy |
| Purchase | "cash register old" | Satisfying, one-off |
| Rent paid | "coins handful" | Lighter than purchase |
| Go To Jail | "cell door clang" | Heavy, memorable |
| Pass GO | "cash register ding" | Bright |
| Bankrupt | "low tone fail" | Sombre, not comic |
| Game over | "short fanfare brass" | Deco-appropriate |
| Tile tap | "ui click soft" | Barely there |
| Turn start | "soft chime" | Only on your own turn |

**Mixing:** effects sit under the voice. When the banker speaks, duck the
effects by roughly 6dB so he's never fighting a cash register.

---

## Numbers

- ~22 events × 4–6 variations = **110–140 clips**
- ~20KB each at 128kbps ≈ **3MB total**
- Load the common ones up front, rare ones lazily

## Open questions

1. **Voice.** `altair` from the example, or a different `voice_id`? Worth
   generating the same four lines in a few voices and picking by ear — this is
   the single biggest decision here.
2. **Does he use player names at all?** Names make it personal but need the
   TTS to pronounce arbitrary usernames, which it will get wrong. Safer
   alternative: colours. "Red is out." Less warm, always correct.
3. **Mute by default?** Most web games should start muted. A talking banker is
   the reason to play, but an unexpected voice on page load loses people.
