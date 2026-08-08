import { StatusBar } from "expo-status-bar";
import { PublicKey } from "@solana/web3.js";
import { useCallback, useEffect, useState } from "react";
import { SafeAreaView, StyleSheet } from "react-native";

import { AuthGate, useAuthSession } from "./src/auth/AuthGate";
import { GameScreen } from "./src/screens/GameScreen";
import { LobbyScreen } from "./src/screens/LobbyScreen";

type Screen = { name: "lobby" } | { name: "game"; pda: PublicKey };

/** URL-backed navigation: `/` is the lobby, `/game/<pda>` is a match.
 *  Games survive refresh and are shareable/spectatable by link. */
function useUrlScreen(): [Screen, (s: Screen) => void] {
  const parse = (): Screen => {
    if (typeof window === "undefined") return { name: "lobby" };
    const match = window.location.pathname.match(/^\/game\/([1-9A-HJ-NP-Za-km-z]{32,44})$/);
    if (match) {
      try {
        return { name: "game", pda: new PublicKey(match[1]) };
      } catch {
        // fall through to lobby
      }
    }
    return { name: "lobby" };
  };

  const [screen, setScreenState] = useState<Screen>(parse);

  useEffect(() => {
    const onPop = () => setScreenState(parse());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const setScreen = useCallback((s: Screen) => {
    const path = s.name === "game" ? `/game/${s.pda.toBase58()}` : "/";
    if (typeof window !== "undefined" && window.location.pathname !== path) {
      window.history.pushState(null, "", path);
    }
    setScreenState(s);
  }, []);

  return [screen, setScreen];
}

function Main() {
  const { wallet } = useAuthSession();
  const [screen, setScreen] = useUrlScreen();

  return screen.name === "lobby" ? (
    <LobbyScreen wallet={wallet} onOpenGame={(pda) => setScreen({ name: "game", pda })} />
  ) : (
    <GameScreen pda={screen.pda} wallet={wallet} onExit={() => setScreen({ name: "lobby" })} />
  );
}

export default function App() {
  return (
    <SafeAreaView style={styles.root}>
      <StatusBar style="light" />
      <AuthGate>
        <Main />
      </AuthGate>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#0b0e1a" },
});
