import { BN, Program } from "@coral-xyz/anchor";
import { LAMPORTS_PER_SOL, PublicKey } from "@solana/web3.js";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { Platform } from "react-native";
import { useAuthSession } from "../auth/AuthGate";
import { BoardCanvas } from "../game/BoardCanvas";
import { demoBoardView } from "../game/demoBoardView";
import { encodeGameId, themeFromGameId, THEMES } from "../lib/board";
import {
  baseConnection,
  enumName,
  fetchActiveGames,
  fetchOpenLobbies,
  gamePda,
  GameState,
  makeProgram,
} from "../lib/solana";
import { GameWallet } from "../lib/wallet";
import { color, font, radius, spacing, type } from "../theme/paper";

interface Props {
  wallet: GameWallet;
  onOpenGame: (pda: PublicKey) => void;
}

type GameRow = { pda: PublicKey; state: GameState };

export function LobbyScreen({ wallet, onOpenGame }: Props) {
  const { label, logout } = useAuthSession();
  const program: Program = useMemo(() => makeProgram(baseConnection, wallet), [wallet]);
  const [balance, setBalance] = useState<number | null>(null);
  const [lobbies, setLobbies] = useState<GameRow[]>([]);
  const [liveGames, setLiveGames] = useState<GameRow[]>([]);
  const [theme, setTheme] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const autoFunded = useRef(false);

  const refresh = useCallback(async () => {
    const [lamports, open, live] = await Promise.all([
      baseConnection.getBalance(wallet.publicKey),
      fetchOpenLobbies(program),
      fetchActiveGames(program),
    ]);
    setBalance(lamports / LAMPORTS_PER_SOL);
    setLobbies(open);
    setLiveGames(live);

    // Web2 onboarding: an empty wallet quietly funds itself from the devnet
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
  }, [program, wallet.publicKey]);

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
      const sig = await baseConnection.requestAirdrop(wallet.publicKey, LAMPORTS_PER_SOL);
      await baseConnection.confirmTransaction(sig, "confirmed");
      await refresh();
    });

  const createGame = () =>
    withBusy("create", async () => {
      const gameId = new BN(encodeGameId(theme, Date.now()).toString());
      const pda = gamePda(wallet.publicKey, gameId);
      await (program.methods as any)
        .createGame(gameId)
        .accountsPartial({ game: pda, creator: wallet.publicKey })
        .rpc();
      onOpenGame(pda);
    });

  const joinGame = (pda: PublicKey) =>
    withBusy(pda.toBase58(), async () => {
      await (program.methods as any)
        .joinGame()
        .accountsPartial({ game: pda, player: wallet.publicKey })
        .rpc();
      onOpenGame(pda);
    });

  const themeOf = (state: GameState) => THEMES[themeFromGameId(state.gameId)];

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
      <Text style={styles.eyebrow}>Devnet · connected</Text>
      <Text style={styles.title}>Table</Text>
      <Text style={styles.subtitle}>on-chain monopoly · solana devnet + magicblock ER</Text>

      <View style={styles.card}>
        <View style={styles.walletRow}>
          <Text style={styles.label}>Your wallet · {label}</Text>
          {logout && (
            <Pressable onPress={logout}>
              <Text style={[styles.label, styles.logoutText]}>log out</Text>
            </Pressable>
          )}
        </View>
        <Text style={styles.mono}>{wallet.publicKey.toBase58()}</Text>
        <Text style={styles.balance}>{balance === null ? "…" : `${balance.toFixed(3)} SOL`}</Text>
        <Pressable style={styles.button} onPress={airdrop} disabled={busy !== null}>
          {busy === "airdrop" ? (
            <ActivityIndicator color={color.ink} />
          ) : (
            <Text style={styles.buttonText}>Airdrop 1 SOL</Text>
          )}
        </Pressable>
        {balance !== null && balance < 0.002 && (
          <>
            <Text style={styles.hint}>
              You need a little devnet SOL to create or join games — it&apos;s free test
              money. If the airdrop button fails, grab some from the faucet:
            </Text>
            <Pressable
              style={styles.button}
              onPress={async () => {
                try {
                  await navigator.clipboard.writeText(wallet.publicKey.toBase58());
                } catch {
                  // clipboard unavailable — address is shown above anyway
                }
                Linking.openURL("https://faucet.solana.com");
              }}
            >
              <Text style={styles.buttonText}>Open faucet (copies your address)</Text>
            </Pressable>
          </>
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>Where do you want to play?</Text>
        <View style={styles.themeRow}>
          {THEMES.map((t) => (
            <Pressable
              key={t.id}
              style={[styles.themeChip, theme === t.id && styles.themeChipActive]}
              onPress={() => setTheme(t.id)}
            >
              <Text style={styles.themeFlag}>{t.flag}</Text>
              <Text
                style={[styles.buttonText, theme === t.id && styles.buttonTextOnDark]}
              >
                {t.name}
              </Text>
            </Pressable>
          ))}
        </View>
        <Pressable
          style={[styles.button, styles.primary]}
          onPress={createGame}
          disabled={busy !== null}
        >
          {busy === "create" ? (
            <ActivityIndicator color={color.primaryText} />
          ) : (
            <Text style={styles.buttonTextOnPrimary}>+ New table</Text>
          )}
        </Pressable>
      </View>

      <Text style={styles.section}>Open lobbies</Text>
      {lobbies.length === 0 && <Text style={styles.hint}>No open games — create one.</Text>}
      {lobbies.map(({ pda, state }) => {
        const seated = state.seats.some(
          (s) => enumName(s.kind) === "human" && s.player.equals(wallet.publicKey),
        );
        return (
          <View key={pda.toBase58()} style={styles.card}>
            <Text style={styles.rowTitle}>
              {themeOf(state).flag} {themeOf(state).name}
            </Text>
            <Text style={styles.label}>
              {state.seatCount}/4 seats · created by {state.creator.toBase58().slice(0, 8)}…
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
                  {seated ? "Open" : "Join"}
                </Text>
              )}
            </Pressable>
          </View>
        );
      })}

      <Text style={styles.section}>Live games · watch</Text>
      {liveGames.length === 0 && <Text style={styles.hint}>Nothing being played right now.</Text>}
      {liveGames.map(({ pda, state }) => (
        <View key={pda.toBase58()} style={styles.card}>
          <Text style={styles.rowTitle}>
            {themeOf(state).flag} {themeOf(state).name} · round {state.round}
          </Text>
          <Text style={styles.label}>
            {state.seatCount} players · {pda.toBase58().slice(0, 8)}…
          </Text>
          <Pressable style={styles.button} onPress={() => onOpenGame(pda)} disabled={busy !== null}>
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
  stack: { flex: 1, backgroundColor: "#241a14" },
  backdrop: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 },
  backdropCanvas: { flex: 1 },
  root: { flex: 1, backgroundColor: "transparent" },
  content: { padding: spacing.xl, maxWidth: 560, width: "100%", alignSelf: "center", gap: spacing.md },
  eyebrow: {
    color: color.gold,
    fontSize: type.micro,
    letterSpacing: 2,
    textTransform: "uppercase",
  },
  title: { color: color.heroInk, fontFamily: font.serif, fontSize: type.display - 24, fontWeight: "700" },
  subtitle: { color: color.heroMuted, marginBottom: spacing.sm, fontSize: type.small },
  card: { backgroundColor: color.paperPanel, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.sm },
  walletRow: { flexDirection: "row", justifyContent: "space-between" },
  label: { color: color.muted, fontSize: type.small },
  logoutText: { color: color.primary },
  rowTitle: { color: color.ink, fontSize: type.label + 2, fontWeight: "800" },
  mono: { color: color.ink, fontFamily: "monospace" as never, fontSize: type.small },
  balance: { color: color.ink, fontSize: type.h2, fontWeight: "700" },
  button: { backgroundColor: color.paperCard, borderRadius: radius.md, padding: spacing.md, alignItems: "center" },
  primary: { backgroundColor: color.primary },
  buttonText: { color: color.ink, fontWeight: "700" },
  buttonTextOnPrimary: { color: color.primaryText, fontWeight: "700" },
  buttonTextOnDark: { color: color.paperPanel },
  themeRow: { flexDirection: "row", gap: spacing.sm },
  themeChip: {
    flex: 1,
    backgroundColor: color.paperCard,
    borderRadius: radius.lg,
    padding: spacing.sm + 2,
    alignItems: "center",
    gap: spacing.xs,
    borderWidth: 2,
    borderColor: "transparent",
  },
  themeChipActive: { borderColor: color.ink, backgroundColor: color.ink },
  themeFlag: { fontSize: 22 },
  section: { color: color.heroInk, fontSize: type.h2 - 2, fontWeight: "800", marginTop: spacing.lg },
  hint: { color: color.heroMuted, fontSize: type.small },
  error: { color: color.error, fontSize: type.small },
});
