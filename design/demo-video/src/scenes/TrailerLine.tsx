import React from "react";
import { interpolate, useCurrentFrame, Easing } from "remotion";
import { loadFont } from "@remotion/google-fonts/PlayfairDisplay";

const { fontFamily } = loadFont("normal", { weights: ["700", "900"], subsets: ["latin"] });

/**
 * One punchy line of trailer text — fades/scales in, holds, fades out.
 * Fragments (split by " / ") stagger in one after another so short phrases
 * like "Buy it. / Own it. / Bankrupt everyone." land as separate beats.
 */
export const TrailerLine: React.FC<{
  text: string;
  accent?: string;
  size?: number;
  durationInFrames: number;
}> = ({ text, accent, size = 92, durationInFrames }) => {
  const frame = useCurrentFrame();
  const fragments = text.split(" / ");
  const perFragment = durationInFrames / fragments.length;

  const globalFade = interpolate(
    frame,
    [0, 8, durationInFrames - 10, durationInFrames],
    [0, 1, 1, 0],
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
        opacity: globalFade,
        pointerEvents: "none",
      }}
    >
      {/* The board floor is pale cream, so white text alone disappears over
          it — a soft radial scrim behind the text block holds contrast
          regardless of what's happening in the 3D scene underneath. */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background:
            "radial-gradient(60% 45% at 50% 50%, rgba(15,10,7,0.62) 0%, rgba(15,10,7,0.28) 55%, rgba(15,10,7,0) 78%)",
        }}
      />
      <div
        style={{
          position: "relative",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 6,
        }}
      >
      {fragments.map((frag, i) => {
        const localFrom = i * perFragment;
        const local = frame - localFrom;
        const scale = interpolate(local, [0, 14], [0.88, 1], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
          easing: Easing.out(Easing.cubic),
        });
        const opacity = interpolate(local, [0, 10], [0, 1], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        });
        const isAccent = accent && frag.toLowerCase().includes(accent.toLowerCase());

        return (
          <div
            key={i}
            style={{
              fontFamily,
              fontWeight: 900,
              fontSize: size,
              lineHeight: 1.06,
              letterSpacing: "-0.01em",
              color: isAccent ? "#f0c264" : "#ffffff",
              textAlign: "center",
              textShadow:
                "0 2px 0 rgba(0,0,0,0.85), 0 4px 14px rgba(0,0,0,0.8), 0 14px 46px rgba(0,0,0,0.6)",
              scale,
              opacity,
              maxWidth: "80%",
            }}
          >
            {frag}
          </div>
        );
      })}
      </div>
    </div>
  );
};
