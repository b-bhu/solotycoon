import React from "react";
import { interpolate, useCurrentFrame, Easing } from "remotion";
import { loadFont } from "@remotion/google-fonts/PlayfairDisplay";

const { fontFamily } = loadFont("normal", { weights: ["700"], subsets: ["latin"] });

/**
 * Closing card: hard cut to black, then the wordmark settles in.
 *
 * The cut must be a real hard cut — the camera in CameraRig is still mid-zoom
 * on the dice close-up for the first few frames of this scene, so a slow or
 * partial fade let that ugly crop show through. Frame 0 of this scene is
 * fully opaque immediately.
 */
export const Wordmark: React.FC<{ durationInFrames: number }> = ({ durationInFrames }) => {
  const frame = useCurrentFrame();

  const blackout = 1;
  const wordOpacity = interpolate(frame, [8, 20], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const wordScale = interpolate(frame, [8, 24], [0.94, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });
  const lineWidth = interpolate(frame, [16, 34], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });
  const finalFade = interpolate(
    frame,
    [durationInFrames - 10, durationInFrames],
    [1, 0.94],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 18,
        // Fully opaque room colour, not translucent — this must hide the 3D
        // scene completely, since the camera is still finishing its zoom
        // when this scene starts.
        background: `rgba(36,26,20,${blackout})`,
      }}
    >
      <div
        style={{
          fontFamily,
          fontWeight: 700,
          fontSize: 88,
          letterSpacing: "0.14em",
          color: "#f2ece0",
          opacity: wordOpacity * finalFade,
          scale: wordScale,
        }}
      >
        SOLOTYCOON
      </div>
      <div
        style={{
          width: 340 * lineWidth,
          height: 2,
          background: "#d9a12c",
          opacity: wordOpacity,
        }}
      />
      <div
        style={{
          fontFamily: "ui-sans-serif, system-ui, sans-serif",
          fontSize: 20,
          letterSpacing: "0.12em",
          textTransform: "uppercase",
          color: "#b8ab98",
          opacity: interpolate(frame, [24, 38], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          }),
        }}
      >
        Solana · MagicBlock
      </div>
    </div>
  );
};
