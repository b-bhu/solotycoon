/**
 * Tile inspector — tap a tile to read what it costs, what it charges, and who
 * owns it.
 *
 * A tile can only ever print its name and price; rent, ownership and the group
 * rules need somewhere to live, and this is it — which also keeps the board
 * itself uncluttered. Ported from the design's #card, with the demo's
 * hardcoded owners replaced by live chain state.
 */
import { Pressable, StyleSheet, Text, View } from "react-native";

import { RULES, type TileInfo } from "../lib/board";
import { color, radius, SEAT_COLORS, spacing, type } from "../theme/paper";

interface Props {
  tile: TileInfo;
  /** Seat index of the owner, or null when unowned. */
  ownerSeat: number | null;
  ownerName: string | null;
  /** True when the owner holds every tile in this colour group. */
  fullSet: boolean;
  /** Railroads owned by this tile's owner, for the 25/50/100/200 ladder. */
  railroadsOwned: number;
  onClose: () => void;
}

const KIND_LABEL: Record<TileInfo["kind"], string> = {
  property: "Property",
  railroad: "Railroad",
  utility: "Utility",
  tax: "Tax",
  chance: "Chance",
  chest: "Community Chest",
  go: "Corner",
  jailVisit: "Corner",
  freeParking: "Corner",
  goToJail: "Corner",
};

interface Row {
  label: string;
  value: string;
  /** Highlighted as the rent actually in force right now. */
  active?: boolean;
}

/** The rows and footnote for a tile, by kind. Mirrors the program's rules. */
function describe(
  tile: TileInfo,
  fullSet: boolean,
  railroadsOwned: number,
): { rows: Row[]; note?: string } {
  switch (tile.kind) {
    case "property": {
      const base = tile.rent ?? 0;
      return {
        rows: [
          { label: "Price", value: `$${tile.price}` },
          { label: "Rent", value: `$${base}`, active: !fullSet },
          { label: "Rent, full set", value: `$${base * 2}`, active: fullSet },
        ],
        note: "Owning every tile in this colour doubles the rent.",
      };
    }
    case "railroad":
      return {
        rows: [
          { label: "Price", value: `$${tile.price}` },
          ...[1, 2, 3, 4].map((n) => ({
            label: `Rent · ${n} railroad${n > 1 ? "s" : ""}`,
            value: `$${RULES.railroadRentPer * 2 ** (n - 1)}`,
            active: n === railroadsOwned,
          })),
        ],
      };
    case "utility":
      return {
        rows: [
          { label: "Price", value: `$${tile.price}` },
          { label: "Rent · one owned", value: `dice × ${RULES.utilityMultOne}` },
          { label: "Rent · both owned", value: `dice × ${RULES.utilityMultBoth}` },
        ],
      };
    case "tax":
      return { rows: [{ label: "You pay", value: `$${tile.price}` }] };
    case "chance":
      return { rows: [{ label: "You pay", value: `$${RULES.chanceFee}` }] };
    case "chest":
      return { rows: [{ label: "You receive", value: `$${RULES.chestPayout}` }] };
    case "jailVisit":
      return {
        rows: [
          { label: "Fine to leave", value: `$${RULES.jailFine}` },
          { label: "Max turns held", value: `${RULES.maxJailTurns}` },
        ],
        note: "Rolling doubles walks you free, but earns no extra roll.",
      };
    case "go":
      return { rows: [{ label: "Salary", value: `$${RULES.goSalary}` }] };
    case "goToJail":
      return { rows: [], note: "Sends you straight to Jail. You do not collect salary." };
    case "freeParking":
      return { rows: [], note: "Nothing happens here." };
  }
}

export function TileCard({
  tile,
  ownerSeat,
  ownerName,
  fullSet,
  railroadsOwned,
  onClose,
}: Props) {
  const { rows, note } = describe(tile, fullSet, railroadsOwned);
  const ownable = tile.price > 0 && tile.kind !== "tax";

  return (
    <View style={styles.card}>
      <View style={[styles.band, { backgroundColor: tile.color ?? color.paperCardAlt }]} />
      <Pressable style={styles.close} onPress={onClose} hitSlop={10}>
        <Text style={styles.closeText}>×</Text>
      </Pressable>

      <Text style={styles.name}>{tile.name}</Text>
      <Text style={styles.kind}>{KIND_LABEL[tile.kind]}</Text>

      <View style={styles.rows}>
        {rows.map((r) => (
          <View key={r.label} style={styles.row}>
            <Text style={[styles.rowLabel, r.active && styles.rowActive]}>{r.label}</Text>
            <Text style={[styles.rowValue, r.active && styles.rowActive]}>{r.value}</Text>
          </View>
        ))}
        {note && <Text style={styles.note}>{note}</Text>}
      </View>

      {ownerSeat !== null ? (
        <Text
          style={[
            styles.owner,
            { backgroundColor: SEAT_COLORS[ownerSeat % SEAT_COLORS.length], color: "#fff" },
          ]}
        >
          Owned by {ownerName}
        </Text>
      ) : ownable ? (
        <Text style={styles.ownerFree}>Unowned — available to buy</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: 260,
    backgroundColor: color.paperPanel,
    borderRadius: radius.lg,
    overflow: "hidden",
    paddingBottom: spacing.sm,
  },
  band: { height: 34 },
  close: {
    position: "absolute",
    top: spacing.xs,
    right: spacing.xs,
    width: 26,
    height: 26,
    alignItems: "center",
    justifyContent: "center",
  },
  closeText: { color: color.ink, fontSize: 20, lineHeight: 22, fontWeight: "700" },
  name: {
    marginTop: spacing.md,
    marginHorizontal: spacing.md,
    fontSize: 17,
    fontWeight: "700",
    color: color.ink,
  },
  kind: {
    marginHorizontal: spacing.md,
    marginBottom: spacing.xs,
    fontSize: type.small,
    color: color.muted,
    textTransform: "uppercase",
    letterSpacing: 1,
  },
  rows: { paddingHorizontal: spacing.md },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: color.paperCardAlt,
  },
  rowLabel: { color: color.muted, fontSize: type.small },
  rowValue: { color: color.ink, fontWeight: "700", fontSize: type.small },
  // The rent actually in force, given who owns what right now.
  rowActive: { color: color.gold },
  note: {
    color: color.muted,
    fontSize: type.small,
    fontStyle: "italic",
    paddingVertical: spacing.xs,
  },
  owner: {
    marginTop: spacing.xs,
    marginHorizontal: spacing.md,
    borderRadius: radius.sm,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
    fontSize: type.small,
    fontWeight: "700",
    textAlign: "center",
    overflow: "hidden",
  },
  ownerFree: {
    marginTop: spacing.xs,
    marginHorizontal: spacing.md,
    borderRadius: radius.sm,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
    backgroundColor: color.paperCardAlt,
    color: color.muted,
    fontSize: type.small,
    textAlign: "center",
    overflow: "hidden",
  },
});
