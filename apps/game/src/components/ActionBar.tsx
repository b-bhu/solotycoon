import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";

import { color, radius, spacing, type } from "../theme/paper";

interface Props {
  busy: boolean;
  /** Lobby state: waiting for players / creator controls. */
  showLobbyControls: boolean;
  isCreator: boolean;
  canStart: boolean;
  seatCount: number;
  onAddBot?: () => void;
  onStartGame?: () => void;
  /** Turn state: it's this wallet's turn and an action is due. */
  showRollControls: boolean;
  inJail: boolean;
  onRoll?: () => void;
  onPayBail?: () => void;
  /** Buy-decision state. */
  showBuyDecision: boolean;
  tileName?: string;
  tilePrice?: number;
  onBuy?: () => void;
  onPass?: () => void;
  /** Settlement, once the game has ended. */
  showSettle: boolean;
  canSettle: boolean;
  onSettle?: () => void;
}

/**
 * All side-panel action buttons for the current phase — roll / buy+pass /
 * pay bail / settle. Pure presentation: props in, callbacks out, no hooks.
 */
export function ActionBar({
  busy,
  showLobbyControls,
  isCreator,
  canStart,
  seatCount,
  onAddBot,
  onStartGame,
  showRollControls,
  inJail,
  onRoll,
  onPayBail,
  showBuyDecision,
  tileName,
  tilePrice,
  onBuy,
  onPass,
  showSettle,
  canSettle,
  onSettle,
}: Props) {
  return (
    <View style={styles.root}>
      {showLobbyControls && (
        <View style={styles.group}>
          <Text style={styles.hint}>{seatCount}/4 seats filled</Text>
          {isCreator && (
            <>
              <Pressable style={styles.button} disabled={busy} onPress={onAddBot}>
                <Text style={styles.buttonText}>+ Add bot</Text>
              </Pressable>
              <Pressable
                style={[styles.button, styles.primary, !canStart && styles.disabled]}
                disabled={busy || !canStart}
                onPress={onStartGame}
              >
                <Text style={styles.buttonTextOnPrimary}>Start game</Text>
              </Pressable>
            </>
          )}
        </View>
      )}

      {showRollControls && (
        <View style={styles.group}>
          <Pressable style={[styles.button, styles.primary]} disabled={busy} onPress={onRoll}>
            {busy ? (
              <ActivityIndicator color={color.primaryText} />
            ) : (
              <Text style={styles.buttonTextOnPrimary}>Roll dice</Text>
            )}
          </Pressable>
          {inJail && (
            <Pressable style={styles.button} disabled={busy} onPress={onPayBail}>
              <Text style={styles.buttonText}>Pay $50 bail</Text>
            </Pressable>
          )}
        </View>
      )}

      {showBuyDecision && (
        <View style={styles.group}>
          <Text style={styles.hint}>
            Buy {tileName} for ${tilePrice}?
          </Text>
          <Pressable style={[styles.button, styles.primary]} disabled={busy} onPress={onBuy}>
            <Text style={styles.buttonTextOnPrimary}>Buy — ${tilePrice}</Text>
          </Pressable>
          <Pressable style={styles.button} disabled={busy} onPress={onPass}>
            <Text style={styles.buttonText}>Pass</Text>
          </Pressable>
        </View>
      )}

      {showSettle && (
        <Pressable
          style={[styles.button, styles.primary, !canSettle && styles.disabled]}
          disabled={busy || !canSettle}
          onPress={onSettle}
        >
          <Text style={styles.buttonTextOnPrimary}>{canSettle ? "Settle to Solana" : "Settled"}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.sm },
  group: { gap: spacing.sm, marginTop: spacing.sm },
  button: {
    backgroundColor: color.paperCard,
    borderRadius: radius.md,
    padding: spacing.md,
    alignItems: "center",
  },
  primary: { backgroundColor: color.primary },
  disabled: { opacity: 0.5 },
  buttonText: { color: color.ink, fontWeight: "700", fontSize: type.label },
  buttonTextOnPrimary: { color: color.primaryText, fontWeight: "700", fontSize: type.label },
  hint: { color: color.muted, fontSize: type.small },
});
