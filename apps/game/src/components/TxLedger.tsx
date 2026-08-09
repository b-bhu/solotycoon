/**
 * Live transaction ticker.
 *
 * Every move in this game is a real transaction, which is the whole point —
 * so show them. Each line links to the explorer: base-layer transactions to
 * Solana's, rollup transactions to MagicBlock's.
 */
import { Linking, Platform, Pressable, StyleSheet, Text, View } from "react-native";

import type { GameTx } from "../hooks/useGame";
import { color, radius, spacing, type } from "../theme/paper";

interface Props {
  txs: GameTx[];
}

function explorerUrl(tx: GameTx): string {
  return tx.onEr
    ? `https://explorer.magicblock.app/tx/${tx.signature}?cluster=devnet`
    : `https://explorer.solana.com/tx/${tx.signature}?cluster=devnet`;
}

export function TxLedger({ txs }: Props) {
  if (txs.length === 0) return null;

  return (
    <View style={styles.root} pointerEvents="box-none">
      <Text style={styles.heading}>ON-CHAIN</Text>
      {txs.map((tx) => (
        <Pressable
          key={tx.signature}
          onPress={() => {
            const url = explorerUrl(tx);
            if (Platform.OS === "web") window.open(url, "_blank", "noopener");
            else void Linking.openURL(url);
          }}
        >
          <Text style={styles.line} numberOfLines={1}>
            <Text style={tx.onEr ? styles.erTag : styles.baseTag}>
              {tx.onEr ? "⚡" : "◎"}
            </Text>{" "}
            {tx.label}{" "}
            <Text style={styles.sig}>{tx.signature.slice(0, 8)}…</Text>
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: 2,
    backgroundColor: color.scrim,
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    maxWidth: 260,
  },
  heading: {
    color: color.heroMuted,
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 1.5,
    marginBottom: 2,
  },
  line: { color: color.heroInk, fontSize: type.small },
  erTag: { color: color.gold },
  baseTag: { color: color.heroMuted },
  sig: { color: color.heroMuted, fontVariant: ["tabular-nums"] },
});
