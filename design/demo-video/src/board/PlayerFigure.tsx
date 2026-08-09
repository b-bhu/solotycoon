import React from "react";

/** Simple chess-piece-style player figure, ported from playerFigure() in
 *  design/board-greybox.html. Pivot at the feet. */
export const PlayerFigure: React.FC<{ color: string; size?: number }> = ({
  color,
  size = 0.46,
}) => {
  const s = size;
  const dark = darken(color, 0.72);
  const legH = s * 0.3;
  const torsoH = s * 0.36;
  const headR = s * 0.17;

  return (
    <group>
      <mesh position={[-s * 0.09, legH / 2, 0]} castShadow>
        <boxGeometry args={[s * 0.13, legH, s * 0.15]} />
        <meshStandardMaterial color={dark} roughness={0.72} />
      </mesh>
      <mesh position={[s * 0.09, legH / 2, 0]} castShadow>
        <boxGeometry args={[s * 0.13, legH, s * 0.15]} />
        <meshStandardMaterial color={dark} roughness={0.72} />
      </mesh>
      <mesh position={[0, legH + torsoH * 0.31, 0]} castShadow>
        <boxGeometry args={[s * 0.34, torsoH * 0.62, s * 0.2]} />
        <meshStandardMaterial color={color} roughness={0.72} />
      </mesh>
      <mesh position={[0, legH + torsoH * 0.6 + torsoH * 0.21, 0]} castShadow>
        <boxGeometry args={[s * 0.4, torsoH * 0.42, s * 0.22]} />
        <meshStandardMaterial color={color} roughness={0.72} />
      </mesh>
      <mesh position={[0, legH + torsoH + headR * 0.5, 0]} castShadow>
        <boxGeometry args={[headR * 1.1, headR, headR * 1.1]} />
        <meshStandardMaterial color="#e8c9a8" roughness={0.8} />
      </mesh>
      <mesh position={[0, legH + torsoH + headR + s * 0.015, 0]} castShadow>
        <boxGeometry args={[headR * 1.5, s * 0.03, headR * 1.5]} />
        <meshStandardMaterial color={dark} roughness={0.72} />
      </mesh>
    </group>
  );
};

function darken(hex: string, factor: number) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.round(((n >> 16) & 255) * factor);
  const g = Math.round(((n >> 8) & 255) * factor);
  const b = Math.round((n & 255) * factor);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, "0")}`;
}
