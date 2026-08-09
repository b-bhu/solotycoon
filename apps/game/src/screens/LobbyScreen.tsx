import { BN, Program } from "@coral-xyz/anchor";
import { LAMPORTS_PER_SOL, PublicKey } from "@solana/web3.js";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { useAuth } from "../auth/AuthProvider";
import { BoardCanvas } from "../game/BoardCanvas";
import { demoBoardView } from "../game/demoBoardView";
import { encodeGameId } from "../lib/board";
import {
  baseConnection,
  enumName,
  fetchActiveGames,
  fetchOpenLobbies,
  gamePda,
  GameState,
  makeProgram,
  readOnlyProgram,
} from "../lib/solana";
import { color, font, radius, spacing, type } from "../theme/paper";

interface Props {
  onOpenGame: (pda: PublicKey) => void;
}

type GameRow = { pda: PublicKey; state: GameState };

/** Country themes are built but parked until after the hackathon — every
 *  table is created on the US board for now. */
const DEFAULT_THEME = 0;

export function LobbyScreen({ onOpenGame }: Props) {
  const { wallet, label, ready, connect, logout } = useAuth();
  const [balance, setBalance] = useState<number | null>(null);
  const [lobbies, setLobbies] = useState<GameRow[]>([]);
  const [liveGames, setLiveGames] = useState<GameRow[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const autoFunded = useRef(false);

  // Reads never need a signer, so the lobby lists tables while logged out.
  const program: Program = useMemo(
    () => (wallet ? makeProgram(baseConnection, wallet) : readOnlyProgram()),
    [wallet],
  );

  const refresh = useCallback(async () => {
    const [open, live] = await Promise.all([
      fetchOpenLobbies(program),
      fetchActiveGames(program),
    ]);
    setLobbies(open);
    setLiveGames(live);

    if (!wallet) {
      setBalance(null);
      return;
    }

    const lamports = await baseConnection.getBalance(wallet.publicKey);
    setBalance(lamports / LAMPORTS_PER_SOL);

    // Web2 onboarding: a fresh wallet quietly funds itself from the devnet
    // faucet — the user never has to know what "gas" is unless this fails.
    if (lamports < 0.002 * LAMPORTS_PER_SOL && !autoFunded.current) {
      autoFunded.current = true;
      try {
        const sig = await baseConnection.requestAirdrop(wallet.publicKey, LAMPORTS_PER_SOL);
        await baseConnection.confirmTransaction(sig, "confirmed");
        const funded = await baseConnection.getBalance(wallet.publicKey);
        setBalance(funded / LAMPORTS_PER_SOL);
      } catch {
        // Faucet rate-limited: the manual button and hint stay visible.
      }
    }
  }, [program, wallet]);

  useEffect(() => {
    refresh().catch(() => {});
    const timer = setInterval(() => refresh().catch(() => {}), 10_000);
    return () => clearInterval(timer);
  }, [refresh]);

  const withBusy = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const airdrop = () =>
    withBusy("airdrop", async () => {
      if (!wallet) return;
      const sig = await baseConnection.requestAirdrop(wallet.publicKey, LAMPORTS_PER_SOL);
      await baseConnection.confirmTransaction(sig, "confirmed");
      await refresh();
    });

  const createGame = () => {
    if (!wallet) return connect();
    return withBusy("create", async () => {
      const gameId = new BN(encodeGameId(DEFAULT_THEME, Date.now()).toString());
      const pda = gamePda(wallet.publicKey, gameId);
      await (program.methods as any)
        .createGame(gameId)
        .accountsPartial({ game: pda, creator: wallet.publicKey })
        .rpc();
      onOpenGame(pda);
    });
  };

  const joinGame = (pda: PublicKey) => {
    if (!wallet) return connect();
    return withBusy(pda.toBase58(), async () => {
      await (program.methods as any)
        .joinGame()
        .accountsPartial({ game: pda, player: wallet.publicKey })
        .rpc();
      onOpenGame(pda);
    });
  };

  // Only surfaces when the silent auto-airdrop couldn't fund the wallet.
  const needsFunding = balance !== null && balance < 0.002;

  const veilWeb =
    Platform.OS === "web"
      ? ({
          backgroundImage:
            "radial-gradient(120% 90% at 50% 40%, rgba(36,26,20,.35) 0%, rgba(36,26,20,.9) 75%)",
        } as object)
      : null;

  return (
    <View style={styles.stack}>
      <View style={styles.backdrop} pointerEvents="none">
        <BoardCanvas
          view={demoBoardView}
          cameraMode="ambient"
          interactive={false}
          style={styles.backdropCanvas}
        />
      </View>
      <View style={[styles.backdrop, veilWeb]} pointerEvents="none" />

      <ScrollView style={styles.root} contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <View>
            <Text style={styles.eyebrow}>Solana devnet · MagicBlock</Text>
            <Text style={styles.title}>Table</Text>
          </View>
          {wallet && logout && (
            <Pressable onPress={logout}>
              <Text style={styles.logoutText}>log out</Text>
            </Pressable>
          )}
        </View>
        <Text style={styles.subtitle}>
          Property trading, four players, every roll settled on chain.
        </Text>

        <View style={styles.card}>
          {/* Gas is deliberately invisible: the wallet funds itself from the
              devnet faucet in the background. The only time a player hears
              about SOL is when that quietly failed and they're stuck. */}
          {wallet ? (
            needsFunding ? (
              <>
                <Text style={styles.hintOnPaper}>
                  This table needs a little devnet SOL to sit down — it&apos;s free test
                  money and takes a moment.
                </Text>
                <Pressable style={styles.button} onPress={airdrop} disabled={busy !== null}>
                  {busy === "airdrop" ? (
                    <ActivityIndicator color={color.ink} />
                  ) : (
                    <Text style={styles.buttonText}>Get devnet SOL</Text>
                  )}
                </Pressable>
                <Pressable
                  style={styles.button}
                  onPress={async () => {
                    try {
                      await navigator.clipboard.writeText(wallet.publicKey.toBase58());
                    } catch {
                      // clipboard unavailable; the faucet accepts a pasted address
                    }
                    Linking.openURL("https://faucet.solana.com");
                  }}
                >
                  <Text style={styles.buttonText}>Open faucet (copies your address)</Text>
                </Pressable>
              </>
            ) : (
              <Text style={styles.hintOnPaper}>Signed in as {label}.</Text>
            )
          ) : (
            <Text style={styles.hintOnPaper}>
              Browse any table below. Connect when you want to take a seat.
            </Text>
          )}

          <Pressable
            style={[styles.button, styles.primary]}
            onPress={createGame}
            disabled={busy !== null || !ready}
          >
            {busy === "create" ? (
              <ActivityIndicator color={color.primaryText} />
            ) : (
              <Text style={styles.buttonTextOnPrimary}>
                {wallet ? "+ New table" : "Connect to play"}
              </Text>
            )}
          </Pressable>
        </View>

        <Text style={styles.section}>Open tables</Text>
        {lobbies.length === 0 && <Text style={styles.hint}>No open tables — start one.</Text>}
        {lobbies.map(({ pda, state }) => {
          const seated =
            !!wallet &&
            state.seats.some(
              (s) => enumName(s.kind) === "human" && s.player.equals(wallet.publicKey),
            );
          return (
            <View key={pda.toBase58()} style={styles.card}>
              <Text style={styles.rowTitle}>{state.seatCount}/4 seats</Text>
              <Text style={styles.label}>
                created by {state.creator.toBase58().slice(0, 8)}…
              </Text>
              <Pressable
                style={[styles.button, !seated && styles.primary]}
                onPress={() => (seated ? onOpenGame(pda) : joinGame(pda))}
                disabled={busy !== null}
              >
                {busy === pda.toBase58() ? (
                  <ActivityIndicator color={seated ? color.ink : color.primaryText} />
                ) : (
                  <Text style={seated ? styles.buttonText : styles.buttonTextOnPrimary}>
                    {seated ? "Open" : wallet ? "Join" : "Connect to join"}
                  </Text>
                )}
              </Pressable>
            </View>
          );
        })}

        <Text style={styles.section}>Live tables · watch</Text>
        {liveGames.length === 0 && (
          <Text style={styles.hint}>Nothing being played right now.</Text>
        )}
        {liveGames.map(({ pda, state }) => (
          <View key={pda.toBase58()} style={styles.card}>
            <Text style={styles.rowTitle}>Round {state.round}</Text>
            <Text style={styles.label}>
              {state.seatCount} players · {pda.toBase58().slice(0, 8)}…
            </Text>
            <Pressable style={styles.button} onPress={() => onOpenGame(pda)}>
              <Text style={styles.buttonText}>Watch live</Text>
            </Pressable>
          </View>
        ))}

        {error && <Text style={styles.error}>{error}</Text>}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { flex: 1, backgroundColor: color.heroBg },
  backdrop: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 },
  backdropCanvas: { flex: 1 },
  root: { flex: 1, backgroundColor: "transparent" },
  content: {
    padding: spacing.xl,
    maxWidth: 560,
    width: "100%",
    alignSelf: "center",
    gap: spacing.md,
  },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  eyebrow: {
    color: color.gold,
    fontSize: type.micro,
    letterSpacing: 2,
    textTransform: "uppercase",
  },
  title: {
    color: color.heroInk,
    fontFamily: font.serif,
    fontSize: type.display - 24,
    fontWeight: "700",
  },
  subtitle: { color: color.heroMuted, marginBottom: spacing.sm, fontSize: type.small },
  card: {
    backgroundColor: color.paperPanel,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  label: { color: color.muted, fontSize: type.small },
  logoutText: { color: color.gold, fontSize: type.small },
  rowTitle: { color: color.ink, fontSize: type.label + 2, fontWeight: "800" },
  button: {
    backgroundColor: color.paperCard,
    borderRadius: radius.md,
    padding: spacing.md,
    alignItems: "center",
  },
  primary: { backgroundColor: color.primary },
  buttonText: { color: color.ink, fontWeight: "700" },
  buttonTextOnPrimary: { color: color.primaryText, fontWeight: "700" },
  section: {
    color: color.heroInk,
    fontSize: type.h2 - 2,
    fontWeight: "800",
    marginTop: spacing.lg,
  },
  hint: { color: color.heroMuted, fontSize: type.small },
  hintOnPaper: { color: color.muted, fontSize: type.small },
  error: { color: color.error, fontSize: type.small },
});
