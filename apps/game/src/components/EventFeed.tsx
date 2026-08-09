import { memo } from "react";
import { StyleSheet, Text, View } from "react-native";

import { color, radius, spacing, type } from "../theme/paper";

interface Props {
  lines: string[];
  /** How many recent lines to show behind the latest one. */
  history?: number;
}

/**
 * The play-by-play. Sits centre-top over the board, because this is how you
 * follow what just happened — who moved, who bought, who paid whom.
 *
 * The newest line is the headline and gets full contrast; a few older lines
 * trail behind it, fading, so there's context without a wall of text.
 */
function EventFeedImpl({ lines, history = 3 }: Props) {
  if (lines.length === 0) return null;
  const [latest, ...rest] = lines;

  return (
    <View style={styles.root} pointerEvents="none">
      <Text style={styles.latest} numberOfLines={2}>
        {latest}
      </Text>
      {rest.slice(0, history).map((line, i) => (
        <Text
          key={`${i}-${line}`}
          style={[styles.line, { opacity: 0.62 - i * 0.16 }]}
          numberOfLines={1}
        >
          {line}
        </Text>
      ))}
    </View>
  );
}

export const EventFeed = memo(EventFeedImpl);

const styles = StyleSheet.create({
  root: {
    alignItems: "center",
    gap: 2,
    backgroundColor: color.scrim,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    maxWidth: 460,
  },
  latest: {
    color: color.heroInk,
    fontSize: type.label,
    fontWeight: "700",
    textAlign: "center",
  },
  line: {
    color: color.heroMuted,
    fontSize: type.small,
    textAlign: "center",
  },
});
