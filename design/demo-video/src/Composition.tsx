import { Composition } from "remotion";
import { Main } from "./scenes/Main";
import { FPS, TOTAL_FRAMES } from "./timing";

export const MyComposition = () => {
  return (
    <Composition
      id="Demo"
      component={Main}
      durationInFrames={TOTAL_FRAMES}
      fps={FPS}
      width={1920}
      height={1080}
    />
  );
};
