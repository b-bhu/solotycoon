import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";

import { color, radius, spacing, type } from "../theme/paper";

interface Props {
  busy: boolean;
  /** Lobby state: waiting for players / creator controls. */
  showLobbyControls: boolean;
  isCreator: boolean;
  canStart: boolean;
  seatCount: number;
  canAddBot: boolean;
  onAddBot?: () => void;
  onStartGame?: () => void;
  /** Shown to a visitor who arrived by invite link and has no seat yet. */
  showTakeSeat: boolean;
  onTakeSeat?: () => void;
  /** True once this wallet holds a seat and is waiting on the host. */
  seatedWaiting: boolean;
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
  /** Sharing the table. */
  onInvite?: () => void;
  inviteLabel?: string;
}

/**
 * The action bar: every button for the current phase, laid out in a row so
 * it can dock to the bottom of the screen within thumb reach.
 *
 * Pure presentation — props in, callbacks out, no hooks.
 */
export function ActionBar({
  busy,
  showLobbyControls,
  isCreator,
  canStart,
  seatCount,
  canAddBot,
  onAddBot,
  onStartGame,
  showTakeSeat,
  onTakeSeat,
  seatedWaiting,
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
  onInvite,
  inviteLabel,
}: Props) {
  return (
    <View style={styles.root}>
      {showLobbyControls && (
        <>
          <Text style={styles.hint}>{seatCount}/4 seats</Text>
          {onInvite && (
            <Pressable style={styles.button} onPress={onInvite}>
              <Text style={styles.buttonText}>{inviteLabel ?? "Invite"}</Text>
            </Pressable>
          )}
          {/* A visitor who followed an invite link lands here with no seat.
              Taking one is the whole reason they opened the link, so it is
              the primary action — not a pointer back to the lobby. */}
          {showTakeSeat && (
            <Pressable
              style={[styles.button, styles.primary, styles.wide]}
              disabled={busy}
              onPress={onTakeSeat}
            >
              {busy ? (
                <ActivityIndicator color={color.primaryText} />
              ) : (
                <Text style={styles.buttonTextOnPrimary}>Take a seat</Text>
              )}
            </Pressable>
          )}

          {seatedWaiting && (
            <Text style={styles.seated}>✓ You&apos;re in — waiting for the host to start</Text>
          )}

          {isCreator && (
            <>
              {/* Hidden rather than dimmed at a full table — a dead button
                  next to the primary action is just noise. */}
              {canAddBot && (
                <Pressable style={styles.button} disabled={busy} onPress={onAddBot}>
                  <Text style={styles.buttonText}>+ Add bot</Text>
                </Pressable>
              )}
              <Pressable
                style={[styles.button, styles.primary, !canStart && styles.disabled]}
                disabled={busy || !canStart}
                onPress={onStartGame}
              >
                {busy ? (
                  <ActivityIndicator color={color.primaryText} />
                ) : (
                  <Text style={styles.buttonTextOnPrimary}>Start game</Text>
                )}
              </Pressable>
            </>
          )}
        </>
      )}

      {showRollControls && (
        <>
          {inJail && (
            <Pressable style={styles.button} disabled={busy} onPress={onPayBail}>
              <Text style={styles.buttonText}>Pay $50 bail</Text>
            </Pressable>
          )}
          <Pressable
            style={[styles.button, styles.primary, styles.wide]}
            disabled={busy}
            onPress={onRoll}
          >
            {busy ? (
              <ActivityIndicator color={color.primaryText} />
            ) : (
              <Text style={styles.buttonTextOnPrimary}>Roll dice</Text>
            )}
          </Pressable>
        </>
      )}

      {showBuyDecision && (
        <>
          <Text style={styles.hint}>
            {tileName} · ${tilePrice}
          </Text>
          <Pressable style={styles.button} disabled={busy} onPress={onPass}>
            <Text style={styles.buttonText}>Pass</Text>
          </Pressable>
          <Pressable
            style={[styles.button, styles.primary, styles.wide]}
            disabled={busy}
            onPress={onBuy}
          >
            {busy ? (
              <ActivityIndicator color={color.primaryText} />
            ) : (
              <Text style={styles.buttonTextOnPrimary}>Buy — ${tilePrice}</Text>
            )}
          </Pressable>
        </>
      )}

      {showSettle && (
        <Pressable
          style={[styles.button, styles.primary, styles.wide, !canSettle && styles.disabled]}
          disabled={busy || !canSettle}
          onPress={onSettle}
        >
          <Text style={styles.buttonTextOnPrimary}>
            {canSettle ? "Settle to Solana" : "Settled"}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  button: {
    backgroundColor: color.paperCard,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 48,
  },
  // The primary action gets more width so it's the easy thumb target.
  wide: { minWidth: 180 },
  primary: { backgroundColor: color.primary },
  disabled: { opacity: 0.4 },
  buttonText: { color: color.ink, fontWeight: "700", fontSize: type.label },
  buttonTextOnPrimary: { color: color.primaryText, fontWeight: "700", fontSize: type.label },
  hint: { color: color.muted, fontSize: type.small, marginRight: spacing.xs },
  seated: {
    color: color.gold,
    fontSize: type.small,
    fontWeight: "700",
    marginRight: spacing.xs,
  },
});
