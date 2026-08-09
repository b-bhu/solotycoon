/**
 * The ending. A match that just stops isn't an ending — this is the moment
 * the game has been building to, so it gets the whole screen: who won, what
 * they were worth, and what everyone held.
 *
 * Net worth mirrors the program's net_worth(): cash plus the face value of
 * every tile owned. The chain decides the winner; this only explains why.
 */
import { useEffect, useRef } from "react";
import { Animated, Easing, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { audio } from "../lib/audio";
import { GROUP_COLORS, type TileInfo } from "../lib/board";
import { color, font, radius, SEAT_COLORS, spacing, type } from "../theme/paper";

export interface FinalStanding {
  seat: number;
  name: string;
  isYou: boolean;
  cash: number;
  /** Tiles owned, in board order. */
  holdings: { tile: number; info: TileInfo }[];
  netWorth: number;
  bankrupt: boolean;
}

interface Props {
  standings: FinalStanding[];
  winner: FinalStanding;
  rounds: number;
  /** Settlement to the base layer, if this player can still send it. */
  showSettle: boolean;
  canSettle: boolean;
  busy: boolean;
  onSettle?: () => void;
  onExit: () => void;
}

export function WinnerScreen({
  standings,
  winner,
  rounds,
  showSettle,
  canSettle,
  busy,
  onSettle,
  onExit,
}: Props) {
  // One rise-and-settle on mount. The flourish is the point — this screen
  // should feel like an arrival, not another panel.
  const enter = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(enter, {
      toValue: 1,
      duration: 620,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
    // The flourish belongs to whoever is watching: a win for them, or the
    // sag of watching someone else take it.
    if (winner.isYou) audio.win();
    else audio.lose();
    // Deliberately mount-only — the result cannot change once decided.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enter]);

  const rise = enter.interpolate({ inputRange: [0, 1], outputRange: [28, 0] });

  return (
    <View style={styles.root}>
      <Animated.View style={[styles.card, { opacity: enter, transform: [{ translateY: rise }] }]}>
        <Text style={styles.eyebrow}>ROUND {rounds} · FINAL</Text>

        <View style={styles.crownRow}>
          <Text style={styles.crown}>🏆</Text>
          <View style={[styles.swatch, { backgroundColor: SEAT_COLORS[winner.seat % 4] }]} />
          <Text style={styles.winnerName}>{winner.isYou ? "You win" : `${winner.name} wins`}</Text>
        </View>
        <Text style={styles.winnerWorth}>${winner.netWorth.toLocaleString()} net worth</Text>

        <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
          {standings.map((s, rank) => (
            <View key={s.seat} style={[styles.row, rank === 0 && styles.rowWinner]}>
              <Text style={styles.rank}>{rank + 1}</Text>
              <View style={[styles.rowSwatch, { backgroundColor: SEAT_COLORS[s.seat % 4] }]} />
              <View style={styles.rowMain}>
                <Text style={styles.rowName}>
                  {s.name}
                  {s.isYou ? " (you)" : ""}
                  {s.bankrupt ? " · bankrupt" : ""}
                </Text>
                <Text style={styles.rowSub}>
                  ${s.cash.toLocaleString()} cash · {s.holdings.length} propert
                  {s.holdings.length === 1 ? "y" : "ies"}
                </Text>
                {/* Colour pips for what they held — the board at a glance. */}
                {s.holdings.length > 0 && (
                  <View style={styles.pips}>
                    {s.holdings.map((h) => (
                      <View
                        key={h.tile}
                        style={[
                          styles.pip,
                          { backgroundColor: h.info.color ?? color.hairlineStrong },
                        ]}
                      />
                    ))}
                  </View>
                )}
              </View>
              <Text style={styles.rowWorth}>${s.netWorth.toLocaleString()}</Text>
            </View>
          ))}
        </ScrollView>

        <View style={styles.actions}>
          {showSettle && (
            <Pressable
              style={[styles.button, styles.primary, !canSettle && styles.disabled]}
              disabled={busy || !canSettle}
              onPress={onSettle}
            >
              <Text style={styles.buttonTextOnPrimary}>
                {canSettle ? "Settle to Solana" : "Settled ✓"}
              </Text>
            </Pressable>
          )}
          <Pressable style={styles.button} onPress={onExit}>
            <Text style={styles.buttonText}>Back to lobby</Text>
          </Pressable>
        </View>
      </Animated.View>
    </View>
  );
}

/** Group swatch legend, unused here but kept beside the pips it explains. */
export const GROUP_SWATCHES = GROUP_COLORS;

const styles = StyleSheet.create({
  root: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(36,26,20,0.82)",
    padding: spacing.lg,
  },
  card: {
    width: "100%",
    maxWidth: 460,
    maxHeight: "100%",
    backgroundColor: color.paperPanel,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  eyebrow: {
    color: color.muted,
    fontSize: type.small,
    fontWeight: "800",
    letterSpacing: 1.5,
    textAlign: "center",
  },
  crownRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  crown: { fontSize: 30 },
  swatch: { width: 18, height: 18, borderRadius: radius.sm },
  winnerName: { color: color.ink, fontSize: type.h2, fontFamily: font.serif, fontWeight: "700" },
  winnerWorth: {
    color: color.gold,
    fontSize: type.label,
    fontWeight: "800",
    textAlign: "center",
    marginBottom: spacing.sm,
  },
  list: { flexGrow: 0 },
  listContent: { gap: spacing.xs },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: color.paperCard,
    borderRadius: radius.md,
    padding: spacing.sm,
    borderWidth: 1.5,
    borderColor: "transparent",
  },
  rowWinner: { borderColor: color.gold, backgroundColor: color.paperCardAlt },
  rank: { color: color.muted, fontWeight: "800", fontSize: type.small, width: 14 },
  rowSwatch: { width: 14, height: 14, borderRadius: 3 },
  rowMain: { flex: 1, gap: 2 },
  rowName: { color: color.ink, fontWeight: "700", fontSize: type.label },
  rowSub: { color: color.muted, fontSize: type.small },
  pips: { flexDirection: "row", flexWrap: "wrap", gap: 3, marginTop: 2 },
  pip: { width: 12, height: 6, borderRadius: 2 },
  rowWorth: { color: color.ink, fontWeight: "800", fontSize: type.label },
  actions: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.md },
  button: {
    flex: 1,
    backgroundColor: color.paperCard,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    alignItems: "center",
  },
  primary: { backgroundColor: color.primary },
  disabled: { opacity: 0.5 },
  buttonText: { color: color.ink, fontWeight: "700", fontSize: type.label },
  buttonTextOnPrimary: { color: color.primaryText, fontWeight: "700", fontSize: type.label },
});
