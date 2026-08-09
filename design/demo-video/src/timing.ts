export const FPS = 30;

// Audio is 21.84s (verified via @remotion/media-parser). Scenes are cut
// against the VO's natural beats, with ~1s held after the last line for the
// wordmark to land before the video ends.
export const AUDIO_SECONDS = 21.84;
export const TAIL_SECONDS = 1.6;
export const TOTAL_SECONDS = AUDIO_SECONDS + TAIL_SECONDS;
export const TOTAL_FRAMES = Math.round(TOTAL_SECONDS * FPS);

const sec = (s: number) => Math.round(s * FPS);

// Scene boundaries in frames, matching design/demo-video.md's shot list beats
// to the actual VO timing.
export const SCENES = {
  hook: { from: sec(0), duration: sec(2.6) }, // "You know this game."
  montage: { from: sec(2.6), duration: sec(4.1) }, // "Buy it. Own it. Bankrupt everyone."
  onChain: { from: sec(6.7), duration: sec(2.1) }, // "Now put it on chain."
  noServer: { from: sec(8.8), duration: sec(4.0) }, // "No server... no house..."
  justBoard: { from: sec(12.8), duration: sec(3.0) }, // "Just the board. The dice..."
  instant: { from: sec(15.8), duration: sec(2.4) }, // "Your move lands the second..."
  counts: { from: sec(18.2), duration: sec(2.4) }, // "Four players. Forty tiles. One tycoon."
  visits: { from: sec(20.6), duration: sec(1.24) }, // "Everyone else just visits."
  wordmark: { from: sec(AUDIO_SECONDS), duration: sec(TAIL_SECONDS) }, // "Become the SoloTycoon."
} as const;
