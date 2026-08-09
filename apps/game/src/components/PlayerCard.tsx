import { memo } from "react";
import { StyleSheet, Text, View } from "react-native";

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
      </View>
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
});
