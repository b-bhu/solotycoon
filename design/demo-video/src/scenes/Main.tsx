import React from "react";
import { AbsoluteFill, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Audio } from "@remotion/media";
import { ThreeCanvas } from "@remotion/three";
import { Board } from "../board/Board";
import { BoardLights } from "../board/BoardLights";
import { PlayerFigure } from "../board/PlayerFigure";
import { PLAYER_COLORS } from "../board/palette";
import { CameraRig } from "./CameraRig";
import { DiceThrow } from "./DiceThrow";
import { TrailerLine } from "./TrailerLine";
import { GlassReveal } from "./GlassReveal";
import { Wordmark } from "./Wordmark";
import { SCENES } from "../timing";

const ROOM_BG = "#241a14";

/** Four players standing on the board, matching the seat spots used for the
 *  design prototype's review shots — GO, left edge, top, right edge. */
const PLAYERS_ON_BOARD = [
  { color: PLAYER_COLORS[0], x: 5.3, z: 5.3 },
  { color: PLAYER_COLORS[1], x: -5.8, z: 3.2 },
  { color: PLAYER_COLORS[2], x: -0.8, z: -5.8 },
  { color: PLAYER_COLORS[3], x: 5.8, z: -3.8 },
];

const Scene3D: React.FC = () => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();

  // Towers rise in during the opening ~3s, then stay fully built.
  const reveal = Math.min(1, frame / 70);

  // Dice throw plays once, timed to the "instant" beat (scene 6), then holds
  // on the settled result for the rest of the video.
  const diceStart = SCENES.instant.from - 20;
  const diceLocalFrame = frame - diceStart;
  const showDice = diceLocalFrame > -10;

  // Players appear once the board has mostly revealed.
  const playersOpacity = Math.min(1, Math.max(0, (frame - 40) / 20));

  // "Everyone else just visits" (scene 8) — three of the four players sink
  // away, leaving one standing. Player 0 (index 0) is "the tycoon" and stays.
  const visitsLocal = frame - SCENES.visits.from;
  const othersLeaveT =
    visitsLocal < 0 ? 1 : Math.min(1, Math.max(0, 1 - visitsLocal / (SCENES.visits.duration * 0.7)));

  return (
    <ThreeCanvas width={width} height={height} shadows>
      <color attach="background" args={[ROOM_BG]} />
      <fog attach="fog" args={[ROOM_BG, 14, 32]} />
      <BoardLights />
      <CameraRig />
      <Board reveal={reveal} />
      {showDice && (
        <group position={[0, 0.02, 0]}>
          <DiceThrow values={[5, 3]} durationInFrames={26} />
        </group>
      )}
      {playersOpacity > 0 &&
        PLAYERS_ON_BOARD.map((p, i) => {
          const isTheOne = i === 0;
          const perPlayerScale = isTheOne ? playersOpacity : playersOpacity * othersLeaveT;
          if (perPlayerScale <= 0.001) return null;
          return (
            <group key={i} position={[p.x, 0.05, p.z]} scale={perPlayerScale}>
              <PlayerFigure color={p.color} size={0.46} />
            </group>
          );
        })}
    </ThreeCanvas>
  );
};

export const Main: React.FC = () => {
  return (
    <AbsoluteFill style={{ backgroundColor: ROOM_BG }}>
      <Audio src={staticFile("audio/voice.mp3")} />

      {/* One continuous 3D layer for the whole video — remounting per-scene
          would flicker and cost far more to render. */}
      <Sequence layout="none">
        <Scene3D />
      </Sequence>

      {/* Text beats, each its own Sequence so useCurrentFrame() is local. */}
      <Sequence from={SCENES.hook.from} durationInFrames={SCENES.hook.duration} layout="none">
        <TrailerLine text="You know this game." size={100} durationInFrames={SCENES.hook.duration} />
      </Sequence>

      <Sequence
        from={SCENES.montage.from}
        durationInFrames={SCENES.montage.duration}
        layout="none"
      >
        <TrailerLine
          text="Buy it. / Own it. / Bankrupt everyone."
          size={88}
          durationInFrames={SCENES.montage.duration}
        />
      </Sequence>

      <Sequence
        from={SCENES.onChain.from}
        durationInFrames={SCENES.onChain.duration}
        layout="none"
      >
        <TrailerLine
          text="Now put it on chain."
          accent="chain"
          size={104}
          durationInFrames={SCENES.onChain.duration}
        />
      </Sequence>

      <Sequence
        from={SCENES.noServer.from}
        durationInFrames={SCENES.noServer.duration}
        layout="none"
      >
        <GlassReveal durationInFrames={SCENES.noServer.duration} />
        <TrailerLine
          text="No server holding your money. / No house running the odds."
          size={64}
          durationInFrames={SCENES.noServer.duration}
        />
      </Sequence>

      <Sequence
        from={SCENES.justBoard.from}
        durationInFrames={SCENES.justBoard.duration}
        layout="none"
      >
        <TrailerLine
          text="Just the board. / The dice. / Whoever's left standing."
          size={78}
          durationInFrames={SCENES.justBoard.duration}
        />
      </Sequence>

      <Sequence
        from={SCENES.instant.from}
        durationInFrames={SCENES.instant.duration}
        layout="none"
      >
        <TrailerLine
          text="Your move lands the second you make it."
          size={72}
          durationInFrames={SCENES.instant.duration}
        />
      </Sequence>

      <Sequence from={SCENES.counts.from} durationInFrames={SCENES.counts.duration} layout="none">
        <TrailerLine
          text="Four players. / Forty tiles. / One tycoon."
          accent="tycoon"
          size={82}
          durationInFrames={SCENES.counts.duration}
        />
      </Sequence>

      <Sequence from={SCENES.visits.from} durationInFrames={SCENES.visits.duration} layout="none">
        <TrailerLine
          text="Everyone else just visits."
          size={80}
          durationInFrames={SCENES.visits.duration}
        />
      </Sequence>

      <Sequence
        from={SCENES.wordmark.from}
        durationInFrames={SCENES.wordmark.duration}
        layout="none"
      >
        <Wordmark durationInFrames={SCENES.wordmark.duration} />
      </Sequence>
    </AbsoluteFill>
  );
};
