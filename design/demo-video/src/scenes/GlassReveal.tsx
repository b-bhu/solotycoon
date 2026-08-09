import React from "react";
import { interpolate, useCurrentFrame } from "remotion";

/**
 * A frosted panel that clears away to reveal the board underneath — the same
 * beat as the lobby-to-board transition in board-greybox.html, compressed
 * into a few seconds for the "no server, no house" line. Sits as a DOM
 * overlay on top of the ThreeCanvas.
 */
export const GlassReveal: React.FC<{ durationInFrames: number }> = ({
  durationInFrames,
}) => {
  const frame = useCurrentFrame();
  const clear = interpolate(frame, [durationInFrames * 0.45, durationInFrames * 0.85], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        backdropFilter: `blur(${(1 - clear) * 9}px) saturate(${0.85 + clear * 0.15})`,
        background: `rgba(20,14,10,${(1 - clear) * 0.55})`,
        pointerEvents: "none",
      }}
    />
  );
};
