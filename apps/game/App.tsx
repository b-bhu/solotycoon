import { StatusBar } from "expo-status-bar";
import { PublicKey } from "@solana/web3.js";
import { useCallback, useEffect, useState } from "react";
import { SafeAreaView, StyleSheet } from "react-native";

import { AuthProvider } from "./src/auth/AuthProvider";
import { GameScreen } from "./src/screens/GameScreen";
import { LandingScreen } from "./src/screens/LandingScreen";
import { LobbyScreen } from "./src/screens/LobbyScreen";
import { color } from "./src/theme/paper";

type Screen =
  | { name: "landing" }
  | { name: "lobby" }
  | { name: "game"; pda: PublicKey };

/** URL-backed navigation: `/` is the public landing hero, `/lobby` is the
 *  table list, `/game/<pda>` is a match. Every screen renders logged-out;
 *  connecting happens inline when an action needs a signature. */
function useUrlScreen(): [Screen, (s: Screen) => void] {
  const parse = (): Screen => {
    if (typeof window === "undefined") return { name: "landing" };
    const match = window.location.pathname.match(/^\/game\/([1-9A-HJ-NP-Za-km-z]{32,44})$/);
    if (match) {
      try {
        return { name: "game", pda: new PublicKey(match[1]) };
      } catch {
        // fall through to landing
      }
    }
    if (window.location.pathname === "/lobby") return { name: "lobby" };
    return { name: "landing" };
  };

  const [screen, setScreenState] = useState<Screen>(parse);

  useEffect(() => {
    const onPop = () => setScreenState(parse());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const setScreen = useCallback((s: Screen) => {
    const path =
      s.name === "game" ? `/game/${s.pda.toBase58()}` : s.name === "lobby" ? "/lobby" : "/";
    if (typeof window !== "undefined" && window.location.pathname !== path) {
      window.history.pushState(null, "", path);
    }
    setScreenState(s);
  }, []);

  return [screen, setScreen];
}

function Main() {
  const [screen, setScreen] = useUrlScreen();
  const toLobby = useCallback(() => setScreen({ name: "lobby" }), [setScreen]);

  switch (screen.name) {
    case "landing":
      return <LandingScreen onPlay={toLobby} onWatch={toLobby} />;
    case "lobby":
      return <LobbyScreen onOpenGame={(pda) => setScreen({ name: "game", pda })} />;
    case "game":
      return <GameScreen pda={screen.pda} onExit={toLobby} />;
  }
}

export default function App() {
  return (
    <SafeAreaView style={styles.root}>
      <StatusBar style="light" />
      <AuthProvider>
        <Main />
      </AuthProvider>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.heroBg },
});
