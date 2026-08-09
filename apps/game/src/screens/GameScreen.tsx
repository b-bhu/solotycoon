import { PublicKey } from "@solana/web3.js";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";

import { ActionBar } from "../components/ActionBar";
import { EventFeed } from "../components/EventFeed";
import { PlayerCard } from "../components/PlayerCard";
import { TileCard } from "../components/TileCard";
import { TurnCountdown } from "../components/TurnCountdown";
import { TxLedger } from "../components/TxLedger";
import { WinnerScreen, type FinalStanding } from "../components/WinnerScreen";
import { useAuth } from "../auth/AuthProvider";
import { BoardCanvas } from "../game/BoardCanvas";
import { useBoardView } from "../hooks/useBoardView";
import { useGame } from "../hooks/useGame";
import { boardForTheme, groupHoldings, seatLabel, themeFromGameId, THEMES } from "../lib/board";
import { audio } from "../lib/audio";
import { enumName, UNOWNED } from "../lib/solana";
import { color, font, radius, spacing, type } from "../theme/paper";

/** A seat the creator has chosen but not yet committed to the chain. They
 *  are seated by the single start-game transaction, so adding and removing
 *  them before that costs nothing and needs no signature. */
const MAX_SEATS = 4;

interface Props {
  pda: PublicKey;
  onExit: () => void;
}

export function GameScreen({ pda, onExit }: Props) {
  const { wallet, connect } = useAuth();
  const { state, feed, txs, onEr, busy, error, send, startAndDelegate } = useGame(pda, wallet);
  const boardView = useBoardView(state, wallet?.publicKey ?? null);
  const myKey = wallet?.publicKey ?? null;

  const [pendingBots, setPendingBots] = useState(0);
  const [copied, setCopied] = useState(false);
  const [inspecting, setInspecting] = useState<number | null>(null);
  // The chain flips to "awaiting buy" the moment a roll lands, but the piece
  // is still travelling. Asking "buy this?" before it arrives reads as a
  // decision about a tile you haven't reached yet, so hold the prompt.
  const [moving, setMoving] = useState(false);
  const [muted, setMuted] = useState(audio.isMuted);

  const action = useCallback(
    (run: () => Promise<unknown>) => () => {
      // Any button press is a user gesture, which is what browsers require
      // before audio may start. Cheap and idempotent.
      audio.unlock();
      if (!myKey) return connect();
      void run().catch(() => {});
    },
    [myKey, connect],
  );

  const gameId = state?.gameId;
  const startGame = action(async () => {
    if (!gameId) return;
    await startAndDelegate(myKey!, gameId, pendingBots);
    setPendingBots(0);
  });
  const takeSeat = action(() => send("joinGame", { game: pda, player: myKey! }));
  const rollDice = action(() => send("rollDice", { game: pda, player: myKey! }));
  const payBail = action(() => send("payBail", { game: pda, player: myKey! }));
  const buyProperty = action(() => send("buyProperty", { game: pda, player: myKey! }));
  const endTurn = action(() => send("endTurn", { game: pda, player: myKey! }));
  const settleGame = action(() => send("settleGame", { payer: myKey!, game: pda }));

  /** Share the table. The URL is the invite — anyone who opens it can watch,
   *  and can take a seat while the game is still in the lobby. */
  const invite = useCallback(() => {
    if (Platform.OS !== "web") return;
    const url = window.location.href;
    void navigator.clipboard?.writeText(url).then(
      () => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      },
      () => {},
    );
  }, []);

  const mySeat = useMemo(() => {
    if (!state || !myKey) return -1;
    return state.seats.findIndex(
      (s) => enumName(s.kind) === "human" && s.player.equals(myKey),
    );
  }, [state, myKey]);

  // Nudge when the turn comes round. Fires on the transition only — the state
  // updates constantly while it stays your turn, and a chime on every one of
  // those would be maddening.
  const wasMyTurn = useRef(false);
  const isMyTurn =
    !!state && enumName(state.status) === "active" && mySeat >= 0 && state.turn === mySeat;
  useEffect(() => {
    if (isMyTurn && !wasMyTurn.current) audio.yourTurn();
    wasMyTurn.current = isMyTurn;
  }, [isMyTurn]);

  if (!state || !boardView) {
    return (
      <View style={[styles.root, styles.center]}>
        <Text style={styles.h2}>Loading game…</Text>
        {error && <Text style={styles.error}>{error}</Text>}
      </View>
    );
  }

  const board = boardForTheme(themeFromGameId(state.gameId));
  const theme = THEMES[themeFromGameId(state.gameId)];
  const status = enumName(state.status);
  const phase = enumName(state.phase);
  const isCreator = !!myKey && state.creator.equals(myKey);
  const spectating = mySeat === -1;
  const myTurn = status === "active" && !spectating && state.turn === mySeat;
  const currentSeat = state.seats[state.turn];
  const pendingTile = board[currentSeat?.position ?? 0];
  const turnSeat = boardView.seats[boardView.turn];
  const inLobby = status === "lobby";
  // Seats on chain plus the ones waiting to be committed by Start game.
  const totalSeats = state.seatCount + (inLobby ? pendingBots : 0);

  // What the inspector needs to explain the rent actually in force: who owns
  // the tile, whether they hold the whole colour group, and how many
  // railroads they have. The program decides rent; this only describes it.
  const inspectTile = inspecting !== null ? board[inspecting] : null;
  const inspectOwner =
    inspecting !== null && state.board[inspecting].owner !== UNOWNED
      ? state.board[inspecting].owner
      : null;
  const sameGroup = (g: number | undefined) =>
    g === undefined ? [] : board.map((t, i) => (t.group === g ? i : -1)).filter((i) => i >= 0);
  const fullSet =
    inspectOwner !== null && inspectTile?.kind === "property"
      ? sameGroup(inspectTile.group).every((i) => state.board[i].owner === inspectOwner)
      : false;
  const railroadsOwned =
    inspectOwner !== null
      ? sameGroup(8).filter((i) => state.board[i].owner === inspectOwner).length
      : 0;

  // Final standings, ranked. Net worth mirrors the program's net_worth():
  // cash plus the face value of everything owned.
  const standings: FinalStanding[] =
    status === "ended"
      ? state.seats
          .map((seat, i) => {
            if (enumName(seat.kind) === "empty") return null;
            const holdings = state.board
              .map((t, tile) => (t.owner === i ? { tile, info: board[tile] } : null))
              .filter((h): h is { tile: number; info: (typeof board)[number] } => h !== null);
            const cash = seat.balance.toNumber();
            return {
              seat: i,
              name: boardView.seats[i].name,
              isYou: i === mySeat,
              cash,
              holdings,
              netWorth: cash + holdings.reduce((sum, h) => sum + h.info.price, 0),
              bankrupt: seat.bankrupt,
            };
          })
          .filter((s): s is FinalStanding => s !== null)
          // The chain's winner ranks first; everyone else by net worth.
          .sort((a, b) =>
            a.seat === state.winner ? -1 : b.seat === state.winner ? 1 : b.netWorth - a.netWorth,
          )
      : [];

  return (
    <View style={styles.root}>
      {/* The board fills the whole screen — the design's full-bleed stage. */}
      <View style={styles.boardLayer} pointerEvents="box-none">
        <BoardCanvas
          view={boardView}
          cameraMode={spectating ? "flat" : "tilted"}
          interactive
          onTileTap={setInspecting}
          onMovingChange={setMoving}
          style={styles.boardCanvas}
        />
      </View>

      {/* Top bar floats over the board. */}
      <View style={styles.topBar} pointerEvents="box-none">
        <Pressable onPress={onExit}>
          <Text style={styles.link}>← Lobby</Text>
        </Pressable>
        <Text style={styles.badge}>{onEr ? "⚡ EPHEMERAL ROLLUP" : "SOLANA DEVNET"}</Text>
        <Text style={styles.badgeDim}>
          {theme.flag} {theme.name} · {status.toUpperCase()} · round {state.round}
        </Text>
        {spectating && <Text style={styles.spectator}>👁 SPECTATING</Text>}
        <Pressable
          onPress={() => {
            const next = !muted;
            audio.setMuted(next);
            setMuted(next);
            // Unmuting is a gesture, which is also what lets audio start.
            if (!next) audio.unlock();
          }}
          hitSlop={8}
        >
          <Text style={styles.badgeDim}>{muted ? "🔇" : "🔊"}</Text>
        </Pressable>
      </View>

      {/* Players float top-right, narrow enough to leave the board readable. */}
      <View style={styles.players} pointerEvents="box-none">
        {status === "active" && turnSeat && (
          <Text style={styles.turnText}>
            {turnSeat.name}&apos;s turn ·{" "}
            <TurnCountdown deadlineTs={state.turnDeadline.toNumber()} />
          </Text>
        )}

        {state.seats.map((seat, i) => {
          const kind = enumName(seat.kind);
          if (kind === "empty") return null;
          return (
            <PlayerCard
              key={i}
              seatIndex={i}
              token=""
              name={boardView.seats[i].name}
              balance={seat.balance.toString()}
              positionShort={board[seat.position].short}
              inJail={seat.inJail}
              bankrupt={seat.bankrupt}
              isYou={i === mySeat}
              isActiveTurn={state.turn === i && status === "active"}
              holdings={groupHoldings(boardView.owners, i)}
            />
          );
        })}

        {/* Bots chosen but not yet on chain — removable, since nothing has
            been signed for them yet. */}
        {inLobby &&
          Array.from({ length: pendingBots }, (_, n) => {
            const seatIndex = state.seatCount + n;
            return (
              <PlayerCard
                key={`pending-${seatIndex}`}
                seatIndex={seatIndex}
                token=""
                name={seatLabel(seatIndex, true)}
                balance="1500"
                positionShort="GO"
                inJail={false}
                bankrupt={false}
                isYou={false}
                isActiveTurn={false}
                onRemove={isCreator ? () => setPendingBots((b) => b - 1) : undefined}
              />
            );
          })}

        {/* Seat state is announced by the action bar, which is also where the
            visitor can act on it — a hint here would only repeat it. */}
        {spectating && inLobby && !myKey && (
          <Text style={styles.hint}>Connect to take a seat.</Text>
        )}

      </View>

      {/* The play-by-play, centre-top: the one thing you read to follow the
          game, so it sits where the eye already is rather than in a corner. */}
      <View style={styles.commentary} pointerEvents="none">
        <EventFeed lines={feed} />
      </View>

      {/* Tile inspector — opened by tapping a tile on the board. */}
      {inspectTile && (
        <View style={styles.inspector} pointerEvents="box-none">
          <TileCard
            tile={inspectTile}
            ownerSeat={inspectOwner}
            ownerName={inspectOwner !== null ? boardView.seats[inspectOwner].name : null}
            fullSet={fullSet}
            railroadsOwned={railroadsOwned}
            onClose={() => setInspecting(null)}
          />
        </View>
      )}

      {/* Every move is a real transaction — show them, bottom left. */}
      <View style={styles.ledger} pointerEvents="box-none">
        <TxLedger txs={txs} />
      </View>

      {/* The ending. Takes the screen — a match that just stops isn't an end. */}
      {status === "ended" && standings.length > 0 && (
        <WinnerScreen
          standings={standings}
          winner={standings[0]}
          rounds={state.round}
          showSettle={!spectating}
          canSettle={onEr}
          busy={busy}
          onSettle={settleGame}
          onExit={onExit}
        />
      )}

      {/* Actions dock to the bottom, within thumb reach. */}
      <View style={styles.bottomBar} pointerEvents="box-none">
        {error && <Text style={styles.error}>{error}</Text>}
        <ActionBar
          busy={busy}
          showLobbyControls={inLobby}
          isCreator={isCreator}
          canStart={totalSeats >= 2}
          seatCount={totalSeats}
          canAddBot={totalSeats < MAX_SEATS}
          onAddBot={() => setPendingBots((b) => b + 1)}
          onStartGame={startGame}
          // A visitor who followed an invite link can claim a free seat right
          // here; only the creator's own pending bots block the last one.
          showTakeSeat={inLobby && spectating && state.seatCount < MAX_SEATS}
          onTakeSeat={takeSeat}
          seatedWaiting={inLobby && !spectating && !isCreator}
          showRollControls={myTurn && phase === "awaitingRoll" && !moving}
          inJail={mySeat >= 0 && state.seats[mySeat].inJail}
          onRoll={rollDice}
          onPayBail={payBail}
          showBuyDecision={myTurn && phase === "awaitingBuyDecision" && !moving}
          tileName={pendingTile.name}
          tilePrice={pendingTile.price}
          onBuy={buyProperty}
          onPass={endTurn}
          showSettle={status === "ended" && !spectating}
          canSettle={onEr}
          onSettle={settleGame}
          onInvite={Platform.OS === "web" ? invite : undefined}
          inviteLabel={copied ? "Link copied ✓" : "Invite"}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.heroBg },
  center: { alignItems: "center", justifyContent: "center" },
  // Full-bleed. The overlays (commentary, players, ledger, action bar) float
  // over it rather than reserving space, so the board keeps the whole stage —
  // the corners it loses under them carry no tiles.
  boardLayer: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 },
  boardCanvas: { flex: 1 },
  topBar: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    gap: spacing.lg,
    alignItems: "center",
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  players: {
    position: "absolute",
    top: 56,
    right: spacing.lg,
    width: 260,
    gap: spacing.sm,
  },
  commentary: {
    position: "absolute",
    top: 52,
    left: 0,
    right: 0,
    alignItems: "center",
  },
  inspector: {
    position: "absolute",
    top: 56,
    left: spacing.lg,
  },
  ledger: {
    position: "absolute",
    left: spacing.lg,
    bottom: 84,
  },
  bottomBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
  },
  link: { color: color.heroInk, fontWeight: "700", fontSize: type.label },
  badge: { color: color.gold, fontWeight: "800", fontSize: type.small, letterSpacing: 1 },
  badgeDim: { color: color.heroMuted, fontSize: type.small },
  spectator: { color: color.gold, fontWeight: "800", fontSize: type.small },
  h2: { color: color.heroInk, fontSize: type.h2, fontFamily: font.serif },
  turnText: {
    color: color.heroInk,
    fontSize: type.label,
    fontWeight: "700",
    textAlign: "right",
  },
  hint: { color: color.heroMuted, fontSize: type.small, textAlign: "right" },
  error: {
    color: color.error,
    fontSize: type.small,
    backgroundColor: color.paperPanel,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
});
