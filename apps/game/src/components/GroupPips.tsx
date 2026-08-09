/**
 * A player's portfolio at a glance: one pip per colour group they hold,
 * filled in proportion to how much of the set they own.
 *
 * A complete set gets a gold ring — that's the one that doubles rent, so it
 * should be the thing your eye lands on.
 */
import { StyleSheet, Text, View } from "react-native";

import type { GroupHolding } from "../lib/board";
import { color, spacing, type } from "../theme/paper";

interface Props {
  holdings: GroupHolding[];
}

export function GroupPips({ holdings }: Props) {
  if (holdings.length === 0) return null;

  return (
    <View style={styles.row}>
      {holdings.map((h) => (
        <View key={h.group} style={[styles.pip, h.complete && styles.pipComplete]}>
          <View
            style={[
              styles.fill,
              { backgroundColor: h.color, width: `${(h.owned / h.total) * 100}%` },
            ]}
          />
          <Text style={styles.count}>
            {h.owned}/{h.total}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", gap: 4, marginTop: 3 },
  pip: {
    width: 30,
    height: 13,
    borderRadius: 3,
    backgroundColor: color.hairline,
    overflow: "hidden",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "transparent",
  },
  pipComplete: { borderColor: color.gold },
  fill: { position: "absolute", left: 0, top: 0, bottom: 0 },
  count: {
    fontSize: 8,
    fontWeight: "800",
    color: color.ink,
    textAlign: "center",
    // Sits over the fill, so it needs to read on both halves.
    textShadowColor: "rgba(255,255,255,0.7)",
    textShadowRadius: 2,
  },
  spacer: { width: spacing.xs, height: type.small },
});
