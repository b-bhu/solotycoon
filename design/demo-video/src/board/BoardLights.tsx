import React from "react";

/** Warm key + cool fill, matching the board file's lighting so the video and
 *  the interactive prototype read as the same object. */
export const BoardLights: React.FC = () => (
  <>
    <directionalLight
      position={[7, 13, 6]}
      intensity={2.4}
      color="#fff0d8"
      castShadow
      shadow-mapSize={[2048, 2048]}
      shadow-camera-left={-12}
      shadow-camera-right={12}
      shadow-camera-top={12}
      shadow-camera-bottom={-12}
      shadow-camera-near={0.5}
      shadow-camera-far={46}
    />
    <hemisphereLight color="#bcd2e8" groundColor="#8a7f6d" intensity={0.9} />
    <ambientLight intensity={0.15} />
  </>
);
