import { Platform, Pressable, StyleSheet, Text, View } from "react-native";

import { BoardCanvas } from "../game/BoardCanvas";
import { demoBoardView } from "../game/demoBoardView";
import { color, font, radius, spacing, type } from "../theme/paper";

interface Props {
  onPlay: () => void;
  onWatch: () => void;
}

/** Exact gradients from design/landing.html #stageVeil — web-only CSS,
 *  passed through react-native-web's style passthrough. */
const veilWeb =
  Platform.OS === "web"
    ? ({
        backgroundImage:
          "radial-gradient(120% 90% at 50% 40%, rgba(36,26,20,.15) 0%, rgba(36,26,20,.86) 72%), " +
          "linear-gradient(180deg, rgba(36,26,20,.55) 0%, rgba(36,26,20,.2) 40%, #241a14 96%)",
      } as object)
    : null;

const stageWeb =
  Platform.OS === "web" ? ({ filter: "saturate(.92) brightness(.82)" } as object) : null;

/**
 * Public hero screen — no auth required. Recreates design/landing.html:
 * the live 3D board orbits slowly behind the hero, dimmed under a veil,
 * with wordmark header, chain tag, serif headline, CTAs, and footer.
 * "Play now" and "Watch a table" both route to the lobby; the lobby itself
 * decides whether to show the auth gate or drop straight into guest mode.
 */
export function LandingScreen({ onPlay, onWatch }: Props) {
  return (
    <View style={styles.root}>
      <View style={[styles.backdrop, stageWeb]} pointerEvents="none">
        <BoardCanvas
          view={demoBoardView}
          cameraMode="ambient"
          interactive={false}
          style={styles.backdropCanvas}
        />
      </View>
      <View style={[styles.backdrop, veilWeb]} pointerEvents="none" />

      <View style={styles.main}>
        <View style={styles.header}>
          <Text style={styles.wordmark}>SOLOTYCOON</Text>
          <View style={styles.chainTag}>
            <Text style={styles.chainTagText}>Solana · MagicBlock</Text>
          </View>
        </View>

        <View style={styles.hero}>
          <Text style={styles.h1}>
            Buy the block.{"\n"}
            Own the <Text style={styles.h1Accent}>board</Text>.
          </Text>
          <Text style={styles.sub}>
            Property trading, four players, every roll and every rent settled on chain. Moves
            land instantly — no wallet popup on your turn.
          </Text>
          <View style={styles.cta}>
            <Pressable style={styles.playBtn} onPress={onPlay}>
              <Text style={styles.playBtnText}>Play now</Text>
            </Pressable>
            <Pressable style={styles.watchBtn} onPress={onWatch}>
              <Text style={styles.watchBtnText}>Watch a table</Text>
            </Pressable>
          </View>
          <Text style={styles.heroNote}>Connect a wallet when you take a seat — not before.</Text>
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerText}>Built for the MagicBlock Solana Blitz · devnet</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.heroBg },
  backdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  backdropCanvas: { flex: 1 },
  main: { flex: 1, justifyContent: "space-between" },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: spacing.xl + spacing.sm,
    paddingVertical: spacing.xl - spacing.xs,
  },
  wordmark: {
    color: color.heroInk,
    fontFamily: font.serif,
    fontWeight: "700",
    fontSize: 17,
    letterSpacing: 3,
  },
  chainTag: {
    borderWidth: 1,
    borderColor: color.heroBorder,
    borderRadius: radius.pill,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  chainTagText: {
    color: "#b8ab98",
    fontSize: type.small - 1,
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  hero: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    maxWidth: 620,
    width: "100%",
    alignSelf: "center",
    paddingHorizontal: spacing.xl + spacing.sm,
  },
  h1: {
    color: color.heroInk,
    fontFamily: font.serif,
    fontWeight: "700",
    fontSize: type.display,
    lineHeight: type.display * 1.05,
    textAlign: "center",
    marginBottom: spacing.lg + spacing.xs,
  },
  h1Accent: { color: color.gold },
  sub: {
    color: color.heroMuted,
    fontSize: type.title,
    lineHeight: type.title * 1.5,
    textAlign: "center",
    maxWidth: 460,
    marginBottom: spacing.xl + spacing.sm,
  },
  cta: {
    flexDirection: "row",
    gap: spacing.md,
    flexWrap: "wrap",
    justifyContent: "center",
  },
  playBtn: {
    backgroundColor: color.primary,
    borderRadius: radius.md + 1,
    paddingVertical: 15,
    paddingHorizontal: 30,
  },
  playBtnText: { color: color.primaryText, fontWeight: "700", fontSize: type.body },
  watchBtn: {
    backgroundColor: color.heroChip,
    borderRadius: radius.md + 1,
    paddingVertical: 15,
    paddingHorizontal: 30,
    borderWidth: 1,
    borderColor: color.heroBorder,
  },
  watchBtnText: { color: color.heroInk, fontWeight: "700", fontSize: type.body },
  heroNote: { color: color.heroFaint, fontSize: type.small, marginTop: spacing.lg },
  footer: {
    paddingVertical: spacing.xl - spacing.xs,
    paddingHorizontal: spacing.xl,
    alignItems: "center",
  },
  footerText: { color: "#6f6558", fontSize: type.small },
});
