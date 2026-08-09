import { memo } from "react";
import { StyleSheet, Text, View } from "react-native";

import { color, spacing, type } from "../theme/paper";

interface Props {
  lines: string[];
}

/** Narrated event log — newest line (index 0) emphasized. */
function EventFeedImpl({ lines }: Props) {
  return (
    <View style={styles.root}>
      {lines.map((line, i) => (
        <Text key={i} style={[styles.line, i === 0 && styles.latest]}>
          {line}
        </Text>
      ))}
    </View>
  );
}

export const EventFeed = memo(EventFeedImpl);

const styles = StyleSheet.create({
  root: { marginTop: spacing.md, gap: spacing.xs },
  line: { color: color.muted, fontSize: type.small },
  latest: { color: color.ink, fontWeight: "600" },
});
