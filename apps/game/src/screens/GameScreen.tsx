import { PublicKey } from "@solana/web3.js";
import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { useGame } from "../hooks/useGame";
import {
  boardForTheme,
  SEAT_COLORS,
  SEAT_NAMES,
  SEAT_TOKENS,
  themeFromGameId,
  THEMES,
  TileInfo,
} from "../lib/board";
import { enumName, GameState, UNOWNED } from "../lib/solana";
import { GameWallet } from "../lib/wallet";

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
      style={[styles.tile, owner !== UNOWNED && { borderColor: SEAT_COLORS[owner], borderWidth: 2 }]}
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
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);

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
  const secondsLeft = Math.max(0, state.turnDeadline.toNumber() - Math.floor(now / 1000));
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
                {SEAT_TOKENS[state.turn]} {seatLabel(state.turn)}&apos;s turn · {secondsLeft}s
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
              <View
                key={i}
                style={[
                  styles.playerCard,
                  state.turn === i && status === "active" && styles.playerActive,
                ]}
              >
                <Text style={styles.playerToken}>{SEAT_TOKENS[i]}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.playerName, { color: SEAT_COLORS[i] }]}>
                    {seatLabel(i)}
                    {i === mySeat ? " (you)" : ""}
                    {seat.inJail ? " 🚔" : ""}
                  </Text>
                  <Text style={styles.playerSub}>
                    {seat.bankrupt
                      ? "BANKRUPT"
                      : `$${seat.balance.toString()} · ${board[seat.position].short}`}
                  </Text>
                </View>
              </View>
            );
          })}

          {/* Lobby controls */}
          {status === "lobby" && (
            <View style={styles.actions}>
              <Text style={styles.hint}>{state.seatCount}/4 seats filled</Text>
              {isCreator && (
                <>
                  <Pressable
                    style={styles.button}
                    disabled={busy}
                    onPress={() => send("addBot", { game: pda, creator: wallet.publicKey })}
                  >
                    <Text style={styles.buttonText}>+ Add Bot</Text>
                  </Pressable>
                  <Pressable
                    style={[styles.button, styles.primary]}
                    disabled={busy || state.seatCount < 2}
                    onPress={async () => {
                      await send("startGame", { game: pda, creator: wallet.publicKey });
                      await send("delegateGame", { payer: wallet.publicKey, game: pda }, [
                        state.gameId,
                      ]);
                    }}
                  >
                    <Text style={styles.buttonText}>▶ Start Game</Text>
                  </Pressable>
                </>
              )}
              {!isCreator && !spectating && (
                <Text style={styles.hint}>Waiting for creator to start…</Text>
              )}
              {spectating && <Text style={styles.hint}>Join from the lobby to play.</Text>}
            </View>
          )}

          {/* Turn controls */}
          {myTurn && (
            <View style={styles.actions}>
              {phase === "awaitingRoll" && (
                <>
                  <Pressable
                    style={[styles.button, styles.primary]}
                    disabled={busy}
                    onPress={() => send("rollDice", { game: pda, player: wallet.publicKey })}
                  >
                    <Text style={styles.buttonText}>🎲 Roll Dice</Text>
                  </Pressable>
                  {state.seats[mySeat].inJail && (
                    <Pressable
                      style={styles.button}
                      disabled={busy}
                      onPress={() => send("payBail", { game: pda, player: wallet.publicKey })}
                    >
                      <Text style={styles.buttonText}>Pay $50 Bail</Text>
                    </Pressable>
                  )}
                </>
              )}
              {phase === "awaitingBuyDecision" && (
                <>
                  <Text style={styles.hint}>
                    Buy {pendingTile.name} for ${pendingTile.price}?
                  </Text>
                  <Pressable
                    style={[styles.button, styles.primary]}
                    disabled={busy}
                    onPress={() => send("buyProperty", { game: pda, player: wallet.publicKey })}
                  >
                    <Text style={styles.buttonText}>Buy — ${pendingTile.price}</Text>
                  </Pressable>
                  <Pressable
                    style={styles.button}
                    disabled={busy}
                    onPress={() => send("endTurn", { game: pda, player: wallet.publicKey })}
                  >
                    <Text style={styles.buttonText}>Pass</Text>
                  </Pressable>
                </>
              )}
            </View>
          )}

          {status === "ended" && !spectating && (
            <Pressable
              style={[styles.button, styles.primary]}
              disabled={busy || !onEr}
              onPress={() => send("settleGame", { payer: wallet.publicKey, game: pda })}
            >
              <Text style={styles.buttonText}>{onEr ? "Settle to Solana" : "Settled ✓"}</Text>
            </Pressable>
          )}

          {/* Event feed */}
          <View style={styles.feed}>
            {feed.map((line, i) => (
              <Text key={i} style={[styles.feedLine, i === 0 && styles.feedLatest]}>
                {line}
              </Text>
            ))}
          </View>

          {error && <Text style={styles.error}>{error}</Text>}
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#0b0e1a" },
  center: { alignItems: "center", justifyContent: "center" },
  content: { padding: 16, alignItems: "center" },
  topBar: {
    flexDirection: "row",
    gap: 16,
    alignItems: "center",
    marginBottom: 12,
    width: "100%",
    maxWidth: CELL * 11 + 360,
  },
  link: { color: "#3d5afe", fontWeight: "700" },
  badge: { color: "#7cff6b", fontWeight: "800", fontSize: 12, letterSpacing: 1 },
  badgeDim: { color: "#8a93b5", fontSize: 12 },
  spectator: { color: "#ffd166", fontWeight: "800", fontSize: 12 },
  h2: { color: "#fff", fontSize: 20 },
  layout: { flexDirection: "row", gap: 16, flexWrap: "wrap", justifyContent: "center" },
  board: { width: CELL * 11, height: CELL * 11 },
  boardRow: { flexDirection: "row" },
  voidCell: { width: CELL, height: CELL, backgroundColor: "#0e1224" },
  tile: {
    width: CELL,
    height: CELL,
    backgroundColor: "#161d38",
    borderWidth: 1,
    borderColor: "#232b4d",
    padding: 3,
    justifyContent: "flex-start",
  },
  band: { height: 8, borderRadius: 2, marginBottom: 2 },
  tileName: { color: "#c7cdea", fontSize: 9, fontWeight: "700" },
  tilePrice: { color: "#8a93b5", fontSize: 8 },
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
    gap: 8,
  },
  dice: { color: "#fff", fontSize: 40, fontWeight: "900" },
  turnLabel: { color: "#8a93b5", fontSize: 16 },
  winner: { color: "#ffd166", fontSize: 24, fontWeight: "900" },
  panel: { width: 340, gap: 8 },
  playerCard: {
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
    backgroundColor: "#141a30",
    borderRadius: 10,
    padding: 12,
    borderWidth: 2,
    borderColor: "transparent",
  },
  playerActive: { borderColor: "#3d5afe" },
  playerToken: { fontSize: 22 },
  playerName: { fontWeight: "800" },
  playerSub: { color: "#8a93b5", fontSize: 12 },
  actions: { gap: 8, marginTop: 8 },
  button: { backgroundColor: "#26304f", borderRadius: 8, padding: 12, alignItems: "center" },
  primary: { backgroundColor: "#3d5afe" },
  buttonText: { color: "#fff", fontWeight: "700" },
  hint: { color: "#8a93b5", fontSize: 12 },
  feed: { marginTop: 12, gap: 4 },
  feedLine: { color: "#67719c", fontSize: 12 },
  feedLatest: { color: "#c7cdea" },
  error: { color: "#ff5c8a", fontSize: 12, marginTop: 8 },
});
