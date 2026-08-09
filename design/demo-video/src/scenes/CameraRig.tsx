import React from "react";
import { interpolate, useCurrentFrame, Easing } from "remotion";
import { OrbitCamera } from "../board/OrbitCamera";
import { SCENES } from "../timing";

/**
 * Drives the camera through every beat of the video from ONE continuous
 * ThreeCanvas — remounting the canvas per-scene would flicker and is
 * expensive. Each `if` block below corresponds 1:1 to a shot in
 * design/demo-video.md.
 */
export const CameraRig: React.FC = () => {
  const frame = useCurrentFrame();

  // --- Scene 1: hook — close, almost static, board fills the frame.
  if (frame < SCENES.montage.from) {
    const t = frame / SCENES.hook.duration;
    return <OrbitCamera tiltDeg={38} spinDeg={44 + t * 3} distance={9.5} fov={32} />;
  }

  // --- Scene 2: montage — dice / pawn / card. Camera holds close-in, fast
  // pushes handled by the individual prop scenes, not the main camera.
  if (frame < SCENES.onChain.from) {
    const t = (frame - SCENES.montage.from) / SCENES.montage.duration;
    const distance = interpolate(t, [0, 1], [8, 7], { easing: Easing.inOut(Easing.ease) });
    return <OrbitCamera tiltDeg={34} spinDeg={40 + t * 20} distance={distance} fov={30} />;
  }

  // --- Scene 3: "Now put it on chain." — hard pull-back to reveal the WHOLE board.
  if (frame < SCENES.noServer.from) {
    const t = (frame - SCENES.onChain.from) / SCENES.onChain.duration;
    const eased = Easing.out(Easing.cubic)(Math.min(1, t));
    const distance = interpolate(eased, [0, 1], [7, 19]);
    const tilt = interpolate(eased, [0, 1], [34, 42]);
    return <OrbitCamera tiltDeg={tilt} spinDeg={45} distance={distance} fov={28} />;
  }

  // --- Scene 4: "No server... no house..." — wide, slow orbit continues,
  // this is where the lobby-fade DOM overlay sits on top.
  if (frame < SCENES.justBoard.from) {
    const t = (frame - SCENES.noServer.from) / SCENES.noServer.duration;
    return <OrbitCamera tiltDeg={42} spinDeg={45 + t * 25} distance={19} fov={28} />;
  }

  // --- Scene 5: "Just the board. The dice. Whoever's left standing." —
  // faster orbit across the skyline, sizzle-reel energy.
  if (frame < SCENES.instant.from) {
    const t = (frame - SCENES.justBoard.from) / SCENES.justBoard.duration;
    return <OrbitCamera tiltDeg={38} spinDeg={70 + t * 70} distance={16} fov={30} />;
  }

  // --- Scene 6: "Your move lands the second you make it." — push in on the
  // dice-throw hero shot.
  if (frame < SCENES.counts.from) {
    const t = (frame - SCENES.instant.from) / SCENES.instant.duration;
    const distance = interpolate(t, [0, 1], [12, 6.5], {
      easing: Easing.out(Easing.cubic),
    });
    return <OrbitCamera tiltDeg={30} spinDeg={140} distance={distance} fov={26} />;
  }

  // --- Scene 7: "Four players. Forty tiles. One tycoon." — rapid montage,
  // camera does a fast whip-orbit to sell speed under the quick cuts.
  if (frame < SCENES.visits.from) {
    const t = (frame - SCENES.counts.from) / SCENES.counts.duration;
    return <OrbitCamera tiltDeg={40} spinDeg={140 + t * 130} distance={14} fov={30} />;
  }

  // --- Scene 8: "Everyone else just visits." — settle on one lone figure,
  // slow creep in.
  if (frame < SCENES.wordmark.from) {
    const t = (frame - SCENES.visits.from) / SCENES.visits.duration;
    const distance = interpolate(t, [0, 1], [8, 6]);
    return <OrbitCamera tiltDeg={26} spinDeg={270} distance={distance} fov={24} />;
  }

  // --- Scene 9: wordmark — board recedes into darkness behind the logo.
  const t = (frame - SCENES.wordmark.from) / SCENES.wordmark.duration;
  const distance = interpolate(t, [0, 1], [6, 24], { easing: Easing.in(Easing.cubic) });
  return <OrbitCamera tiltDeg={40} spinDeg={270 + t * 10} distance={distance} fov={28} />;
};
