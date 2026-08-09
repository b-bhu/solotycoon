import { PublicKey } from "@solana/web3.js";
import { useCallback, useMemo } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { ActionBar } from "../components/ActionBar";
import { EventFeed } from "../components/EventFeed";
import { PlayerCard } from "../components/PlayerCard";
import { TurnCountdown } from "../components/TurnCountdown";
import { useGame } from "../hooks/useGame";
import {
  boardForTheme,
  SEAT_COLORS as BOARD_SEAT_COLORS,
  SEAT_NAMES,
  SEAT_TOKENS,
  themeFromGameId,
  THEMES,
  TileInfo,
} from "../lib/board";
import { enumName, GameState, UNOWNED } from "../lib/solana";
import { GameWallet } from "../lib/wallet";
import { color, font, radius, spacing, type } from "../theme/paper";

interface Props {
  pda: PublicKey;
  wallet: GameWallet;
  onExit: () => void;
}

/** Map tile index 0-39 to its (row, col) on an 11x11 ring. */
function ringPosition(i: number): [number, number] {
  if (i <= 10) return [10, 10 - i];
  if (i <= 20) return [20 - i, 0];
  if (i <= 30) return [0, i - 20];
  return [i - 30, 10];
}

const CELL = 62;

function Tile({ index, state, board }: { index: number; state: GameState; board: TileInfo[] }) {
  const info = board[index];
  const owner = state.board[index].owner;
  const players = state.seats
    .map((s, i) => ({ s, i }))
    .filter(({ s }) => enumName(s.kind) !== "empty" && !s.bankrupt && s.position === index);

  return (
    <View
      style={[
        styles.tile,
        owner !== UNOWNED && { borderColor: BOARD_SEAT_COLORS[owner], borderWidth: 2 },
      ]}
    >
      {info.color && <View style={[styles.band, { backgroundColor: info.color }]} />}
      <Text style={styles.tileName} numberOfLines={1}>
        {info.short}
      </Text>
      {info.price > 0 && info.kind !== "tax" && <Text style={styles.tilePrice}>${info.price}</Text>}
      <View style={styles.tokens}>
        {players.map(({ i }) => (
          <Text key={i} style={styles.tokenEmoji}>
            {SEAT_TOKENS[i]}
          </Text>
        ))}
      </View>
    </View>
  );
}

export function GameScreen({ pda, wallet, onExit }: Props) {
  const { state, feed, onEr, busy, error, send } = useGame(pda, wallet);

  const addBot = useCallback(
    () => send("addBot", { game: pda, creator: wallet.publicKey }),
    [send, pda, wallet.publicKey],
  );
  const startGame = useCallback(async () => {
    await send("startGame", { game: pda, creator: wallet.publicKey });
    await send("delegateGame", { payer: wallet.publicKey, game: pda }, [state?.gameId]);
  }, [send, pda, wallet.publicKey, state?.gameId]);
  const rollDice = useCallback(
    () => send("rollDice", { game: pda, player: wallet.publicKey }),
    [send, pda, wallet.publicKey],
  );
  const payBail = useCallback(
    () => send("payBail", { game: pda, player: wallet.publicKey }),
    [send, pda, wallet.publicKey],
  );
  const buyProperty = useCallback(
    () => send("buyProperty", { game: pda, player: wallet.publicKey }),
    [send, pda, wallet.publicKey],
  );
  const endTurn = useCallback(
    () => send("endTurn", { game: pda, player: wallet.publicKey }),
    [send, pda, wallet.publicKey],
  );
  const settleGame = useCallback(
    () => send("settleGame", { payer: wallet.publicKey, game: pda }),
    [send, pda, wallet.publicKey],
  );

  const mySeat = useMemo(() => {
    if (!state) return -1;
    return state.seats.findIndex(
      (s) => enumName(s.kind) === "human" && s.player.equals(wallet.publicKey),
    );
  }, [state, wallet.publicKey]);

  if (!state) {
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
  const isCreator = state.creator.equals(wallet.publicKey);
  const spectating = mySeat === -1;
  const myTurn = status === "active" && !spectating && state.turn === mySeat;
  const currentSeat = state.seats[state.turn];
  const pendingTile = board[currentSeat?.position ?? 0];

  const seatLabel = (i: number) =>
    enumName(state.seats[i].kind) === "bot" ? `Bot ${i + 1}` : SEAT_NAMES[i];

  const grid: (number | null)[][] = Array.from({ length: 11 }, () => Array(11).fill(null));
  for (let i = 0; i < 40; i++) {
    const [r, c] = ringPosition(i);
    grid[r][c] = i;
  }

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content} horizontal={false}>
      <View style={styles.topBar}>
        <Pressable onPress={onExit}>
          <Text style={styles.link}>← Lobby</Text>
        </Pressable>
        <Text style={styles.badge}>{onEr ? "⚡ EPHEMERAL ROLLUP" : "SOLANA DEVNET"}</Text>
        <Text style={styles.badgeDim}>
          {theme.flag} {theme.name} · {status.toUpperCase()} · round {state.round}
        </Text>
        {spectating && <Text style={styles.spectator}>👁 SPECTATING</Text>}
      </View>

      <View style={styles.layout}>
        {/* Board */}
        <View style={styles.board}>
          {grid.map((row, r) => (
            <View key={r} style={styles.boardRow}>
              {row.map((tileIndex, c) =>
                tileIndex === null ? (
                  <View key={c} style={styles.voidCell} />
                ) : (
                  <Tile key={c} index={tileIndex} state={state} board={board} />
                ),
              )}
            </View>
          ))}
          <View style={styles.centerOverlay} pointerEvents="none">
            <Text style={styles.dice}>
              🎲 {state.lastRoll[0] || "–"} + {state.lastRoll[1] || "–"}
            </Text>
            {status === "active" && (
              <Text style={styles.turnLabel}>
                {SEAT_TOKENS[state.turn]} {seatLabel(state.turn)}&apos;s turn ·{" "}
                <TurnCountdown deadlineTs={state.turnDeadline.toNumber()} />
              </Text>
            )}
            {status === "ended" && (
              <Text style={styles.winner}>
                🏆 {SEAT_TOKENS[state.winner]} {seatLabel(state.winner)} wins
              </Text>
            )}
          </View>
        </View>

        {/* Side panel */}
        <View style={styles.panel}>
          {state.seats.map((seat, i) => {
            const kind = enumName(seat.kind);
            if (kind === "empty") return null;
            return (
              <PlayerCard
                key={i}
                seatIndex={i}
                token={SEAT_TOKENS[i]}
                name={seatLabel(i)}
                balance={seat.balance.toString()}
                positionShort={board[seat.position].short}
                inJail={seat.inJail}
                bankrupt={seat.bankrupt}
                isYou={i === mySeat}
                isActiveTurn={state.turn === i && status === "active"}
              />
            );
          })}

          {!isCreator && status === "lobby" && !spectating && (
            <Text style={styles.hint}>Waiting for creator to start…</Text>
          )}
          {spectating && status === "lobby" && (
            <Text style={styles.hint}>Join from the lobby to play.</Text>
          )}

          <ActionBar
            busy={busy}
            showLobbyControls={status === "lobby"}
            isCreator={isCreator}
            canStart={state.seatCount >= 2}
            seatCount={state.seatCount}
            onAddBot={addBot}
            onStartGame={startGame}
            showRollControls={myTurn && phase === "awaitingRoll"}
            inJail={mySeat >= 0 && state.seats[mySeat].inJail}
            onRoll={rollDice}
            onPayBail={payBail}
            showBuyDecision={myTurn && phase === "awaitingBuyDecision"}
            tileName={pendingTile.name}
            tilePrice={pendingTile.price}
            onBuy={buyProperty}
            onPass={endTurn}
            showSettle={status === "ended" && !spectating}
            canSettle={onEr}
            onSettle={settleGame}
          />

          <EventFeed lines={feed} />

          {error && <Text style={styles.error}>{error}</Text>}
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.paperBg },
  center: { alignItems: "center", justifyContent: "center" },
  content: { padding: spacing.lg, alignItems: "center" },
  topBar: {
    flexDirection: "row",
    gap: spacing.lg,
    alignItems: "center",
    marginBottom: spacing.md,
    width: "100%",
    maxWidth: CELL * 11 + 360,
  },
  link: { color: color.ink, fontWeight: "700", fontSize: type.label },
  badge: { color: color.gold, fontWeight: "800", fontSize: type.small, letterSpacing: 1 },
  badgeDim: { color: color.muted, fontSize: type.small },
  spectator: { color: color.primary, fontWeight: "800", fontSize: type.small },
  h2: { color: color.ink, fontSize: type.h2, fontFamily: font.serif },
  layout: { flexDirection: "row", gap: spacing.lg, flexWrap: "wrap", justifyContent: "center" },
  board: { width: CELL * 11, height: CELL * 11 },
  boardRow: { flexDirection: "row" },
  voidCell: { width: CELL, height: CELL, backgroundColor: "transparent" },
  tile: {
    width: CELL,
    height: CELL,
    backgroundColor: color.paperPanel,
    borderWidth: 1,
    borderColor: color.hairline,
    padding: 3,
    justifyContent: "flex-start",
  },
  band: { height: 8, borderRadius: 2, marginBottom: 2 },
  tileName: { color: color.ink, fontSize: 9, fontWeight: "700" },
  tilePrice: { color: color.muted, fontSize: 8 },
  tokens: { flexDirection: "row", marginTop: "auto" as never, flexWrap: "wrap" },
  tokenEmoji: { fontSize: 13 },
  centerOverlay: {
    position: "absolute",
    top: CELL,
    left: CELL,
    width: CELL * 9,
    height: CELL * 9,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  dice: { color: color.ink, fontSize: 40, fontWeight: "900" },
  turnLabel: { color: color.mutedSoft, fontSize: 16 },
  winner: { color: color.gold, fontSize: 24, fontWeight: "900", fontFamily: font.serif },
  panel: {
    width: 340,
    gap: spacing.sm,
    backgroundColor: color.paperPanel,
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  hint: { color: color.muted, fontSize: type.small },
  error: { color: color.error, fontSize: type.small, marginTop: spacing.sm },
});
