import { PublicKey } from "@solana/web3.js";
import { useCallback, useMemo } from "react";
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { ActionBar } from "../components/ActionBar";
import { EventFeed } from "../components/EventFeed";
import { PlayerCard } from "../components/PlayerCard";
import { TurnCountdown } from "../components/TurnCountdown";
import { useAuth } from "../auth/AuthProvider";
import { BoardCanvas } from "../game/BoardCanvas";
import { useBoardView } from "../hooks/useBoardView";
import { useGame } from "../hooks/useGame";
import { boardForTheme, themeFromGameId, THEMES } from "../lib/board";
import { enumName } from "../lib/solana";
import { color, font, radius, spacing, type } from "../theme/paper";

interface Props {
  pda: PublicKey;
  onExit: () => void;
}

export function GameScreen({ pda, onExit }: Props) {
  const { wallet, connect } = useAuth();
  const { state, feed, onEr, busy, error, send } = useGame(pda, wallet);
  const { height: windowHeight } = useWindowDimensions();
  const boardView = useBoardView(state, wallet?.publicKey ?? null);
  const myKey = wallet?.publicKey ?? null;

  const addBot = useCallback(() => {
    if (!myKey) return connect();
    return send("addBot", { game: pda, creator: myKey });
  }, [send, pda, myKey, connect]);
  const startGame = useCallback(async () => {
    if (!myKey) return connect();
    await send("startGame", { game: pda, creator: myKey });
    await send("delegateGame", { payer: myKey, game: pda }, [state?.gameId]);
  }, [send, pda, myKey, state?.gameId, connect]);
  const rollDice = useCallback(() => {
    if (!myKey) return connect();
    return send("rollDice", { game: pda, player: myKey });
  }, [send, pda, myKey, connect]);
  const payBail = useCallback(() => {
    if (!myKey) return connect();
    return send("payBail", { game: pda, player: myKey });
  }, [send, pda, myKey, connect]);
  const buyProperty = useCallback(() => {
    if (!myKey) return connect();
    return send("buyProperty", { game: pda, player: myKey });
  }, [send, pda, myKey, connect]);
  const endTurn = useCallback(() => {
    if (!myKey) return connect();
    return send("endTurn", { game: pda, player: myKey });
  }, [send, pda, myKey, connect]);
  const settleGame = useCallback(() => {
    if (!myKey) return connect();
    return send("settleGame", { payer: myKey, game: pda });
  }, [send, pda, myKey, connect]);

  const mySeat = useMemo(() => {
    if (!state || !myKey) return -1;
    return state.seats.findIndex(
      (s) => enumName(s.kind) === "human" && s.player.equals(myKey),
    );
  }, [state, myKey]);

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
        {/* The board — the design's three.js scene, driven by chain state. */}
        <View style={[styles.board, { height: Math.max(560, windowHeight - 140) }]}>
          <BoardCanvas
            view={boardView}
            cameraMode={spectating ? "flat" : "tilted"}
            interactive
            style={styles.boardCanvas}
          />
        </View>

        {/* Side panel */}
        <View style={styles.panel}>
          {status === "active" && turnSeat && (
            <View style={styles.turnRow}>
              <Text style={styles.turnText}>
                {turnSeat.name}&apos;s turn ·{" "}
                <TurnCountdown deadlineTs={state.turnDeadline.toNumber()} />
              </Text>
            </View>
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
              />
            );
          })}

          {!isCreator && status === "lobby" && !spectating && (
            <Text style={styles.hint}>Waiting for creator to start…</Text>
          )}
          {spectating && status === "lobby" && (
            <Text style={styles.hint}>
              {myKey ? "Join from the lobby to play." : "Connect from the lobby to take a seat."}
            </Text>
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
  root: { flex: 1, backgroundColor: color.heroBg },
  center: { alignItems: "center", justifyContent: "center" },
  content: { padding: spacing.lg, alignItems: "center" },
  topBar: {
    flexDirection: "row",
    gap: spacing.lg,
    alignItems: "center",
    marginBottom: spacing.md,
    width: "100%",
    maxWidth: 1200,
  },
  link: { color: color.heroInk, fontWeight: "700", fontSize: type.label },
  badge: { color: color.gold, fontWeight: "800", fontSize: type.small, letterSpacing: 1 },
  badgeDim: { color: color.heroMuted, fontSize: type.small },
  spectator: { color: color.gold, fontWeight: "800", fontSize: type.small },
  h2: { color: color.heroInk, fontSize: type.h2, fontFamily: font.serif },
  layout: {
    flexDirection: "row",
    gap: spacing.lg,
    flexWrap: "wrap",
    justifyContent: "center",
    width: "100%",
    maxWidth: 1200,
  },
  board: {
    flexGrow: 1,
    flexBasis: 560,
    minWidth: 480,
    borderRadius: radius.lg,
    overflow: "hidden",
  },
  boardCanvas: { flex: 1 },
  panel: {
    width: 340,
    gap: spacing.sm,
    backgroundColor: color.paperPanel,
    borderRadius: radius.lg,
    padding: spacing.lg,
    alignSelf: "flex-start",
  },
  turnRow: {
    paddingVertical: spacing.xs,
  },
  turnText: { color: color.muted, fontSize: type.label, fontWeight: "700" },
  hint: { color: color.muted, fontSize: type.small },
  error: { color: color.error, fontSize: type.small, marginTop: spacing.sm },
});
