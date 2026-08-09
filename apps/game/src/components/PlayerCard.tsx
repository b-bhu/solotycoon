import { memo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { GroupPips } from "./GroupPips";
import type { GroupHolding } from "../lib/board";
import { color, radius, SEAT_COLORS, spacing, type } from "../theme/paper";

interface Props {
  seatIndex: number;
  token: string;
  name: string;
  balance: string;
  positionShort: string;
  inJail: boolean;
  bankrupt: boolean;
  isYou: boolean;
  isActiveTurn: boolean;
  /** Shown for bots the creator hasn't committed to the chain yet. */
  onRemove?: () => void;
  /** Colour groups this seat holds, for the portfolio pips. */
  holdings?: GroupHolding[];
}

/** One seat row in the side panel — color swatch, name, balance, state. */
function PlayerCardImpl({
  seatIndex,
  token,
  name,
  balance,
  positionShort,
  inJail,
  bankrupt,
  isYou,
  isActiveTurn,
  onRemove,
  holdings,
}: Props) {
  const swatchColor = SEAT_COLORS[seatIndex % SEAT_COLORS.length];

  return (
    <View style={[styles.row, isActiveTurn && styles.rowActive]}>
      <View style={[styles.swatch, { backgroundColor: swatchColor }]}>
        <Text style={styles.token}>{token}</Text>
      </View>
      <View style={styles.info}>
        <Text style={styles.name}>
          {name}
          {isYou ? " (you)" : ""}
          {inJail ? " · in jail" : ""}
        </Text>
        <Text style={styles.sub}>{bankrupt ? "BANKRUPT" : `$${balance} · ${positionShort}`}</Text>
        {holdings && <GroupPips holdings={holdings} />}
      </View>
      {onRemove && (
        <Pressable style={styles.remove} onPress={onRemove} hitSlop={8}>
          <Text style={styles.removeText}>×</Text>
        </Pressable>
      )}
    </View>
  );
}

export const PlayerCard = memo(PlayerCardImpl);

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    gap: spacing.md - 1,
    alignItems: "center",
    backgroundColor: color.paperCard,
    borderRadius: radius.md,
    padding: spacing.md - 1,
    borderWidth: 1.5,
    borderColor: "transparent",
  },
  rowActive: {
    backgroundColor: color.paperCardAlt,
    borderColor: color.gold,
  },
  swatch: {
    width: 30,
    height: 30,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  token: { fontSize: 16 },
  info: { flex: 1 },
  name: { color: color.ink, fontWeight: "700", fontSize: type.label },
  sub: { color: color.muted, fontSize: type.small },
  remove: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: color.paperCardAlt,
  },
  removeText: { color: color.muted, fontSize: 18, lineHeight: 20, fontWeight: "700" },
});
