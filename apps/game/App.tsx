import { StatusBar } from "expo-status-bar";
import { PublicKey } from "@solana/web3.js";
import { useCallback, useEffect, useState } from "react";
import { SafeAreaView, StyleSheet } from "react-native";

import { AuthGate, useAuthSession } from "./src/auth/AuthGate";
import { GameScreen } from "./src/screens/GameScreen";
import { LandingScreen } from "./src/screens/LandingScreen";
import { LobbyScreen } from "./src/screens/LobbyScreen";
import { color } from "./src/theme/paper";

type Screen =
  | { name: "landing" }
  | { name: "lobby" }
  | { name: "game"; pda: PublicKey };

/** URL-backed navigation: `/` is the public landing hero (no auth), `/lobby`
 *  is the table lobby, `/game/<pda>` is a match. Games survive refresh and
 *  are shareable/spectatable by link. */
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
    const path = s.name === "game" ? `/game/${s.pda.toBase58()}` : s.name === "lobby" ? "/lobby" : "/";
    if (typeof window !== "undefined" && window.location.pathname !== path) {
      window.history.pushState(null, "", path);
    }
    setScreenState(s);
  }, []);

  return [screen, setScreen];
}

/** Auth-gated area: the lobby and any match. Rendered only once the visitor
 *  has chosen to play or watch — never on the public landing screen. */
function AuthedApp({
  screen,
  setScreen,
  initialGuest,
}: {
  screen: Screen;
  setScreen: (s: Screen) => void;
  initialGuest: boolean;
}) {
  const { wallet } = useAuthSession();
  if (screen.name === "landing") return null;
  return screen.name === "lobby" ? (
    <LobbyScreen wallet={wallet} onOpenGame={(pda) => setScreen({ name: "game", pda })} />
  ) : (
    <GameScreen pda={screen.pda} wallet={wallet} onExit={() => setScreen({ name: "lobby" })} />
  );
}

function Main() {
  const [screen, setScreen] = useUrlScreen();
  const [guestIntent, setGuestIntent] = useState(false);

  if (screen.name === "landing") {
    return (
      <LandingScreen
        onPlay={() => {
          setGuestIntent(false);
          setScreen({ name: "lobby" });
        }}
        onWatch={() => {
          setGuestIntent(true);
          setScreen({ name: "lobby" });
        }}
      />
    );
  }

  return (
    <AuthGate initialGuest={guestIntent}>
      <AuthedApp screen={screen} setScreen={setScreen} initialGuest={guestIntent} />
    </AuthGate>
  );
}

export default function App() {
  return (
    <SafeAreaView style={styles.root}>
      <StatusBar style="light" />
      <Main />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.heroBg },
});
