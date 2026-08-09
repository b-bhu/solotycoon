import { useEffect, useState } from "react";
import { StyleSheet, Text } from "react-native";

import { color, type } from "../theme/paper";

interface Props {
  /** Unix seconds when the current turn expires. */
  deadlineTs: number;
}

/**
 * Isolated ticking countdown. Owns its own 500ms timer and local state so
 * only this component re-renders each tick — nothing above it in the tree
 * does. Takes just the deadline; computes "now" internally.
 */
export function TurnCountdown({ deadlineTs }: Props) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, []);

  const secondsLeft = Math.max(0, deadlineTs - Math.floor(now / 1000));

  return <Text style={styles.text}>{secondsLeft}s</Text>;
}

const styles = StyleSheet.create({
  text: { color: color.muted, fontSize: type.label, fontVariant: ["tabular-nums"] },
});
