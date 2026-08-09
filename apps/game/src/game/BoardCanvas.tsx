/**
 * React lifecycle bridge for the three.js board. Owns exactly three jobs:
 * mount the scene into a DOM node, feed it BoardView updates, dispose on
 * unmount. All rendering intelligence lives in src/scene.
 *
 * Web-only: on native it renders an empty view (native board is future work).
 */
import { useEffect, useRef } from "react";
import { Platform, StyleSheet, View, type ViewStyle } from "react-native";

import type { BoardSceneApi, BoardView, CameraMode } from "../scene/types";

interface Props {
  view: BoardView | null;
  cameraMode?: CameraMode;
  interactive?: boolean;
  onTileTap?: (tileIndex: number) => void;
  /** True while a pawn is queued to move or mid-hop. */
  onMovingChange?: (moving: boolean) => void;
  style?: ViewStyle;
}

export function BoardCanvas({
  view,
  cameraMode = "tilted",
  interactive = true,
  onTileTap,
  onMovingChange,
  style,
}: Props) {
  const hostRef = useRef<View>(null);
  const apiRef = useRef<BoardSceneApi | null>(null);
  const viewRef = useRef<BoardView | null>(view);
  // Held in refs so a changing callback identity never remounts the scene.
  const tapRef = useRef(onTileTap);
  tapRef.current = onTileTap;
  const movingRef = useRef(onMovingChange);
  movingRef.current = onMovingChange;

  // Mount once. The scene module is imported lazily so three.js stays out of
  // the initial bundle path for screens that never show a board.
  useEffect(() => {
    if (Platform.OS !== "web") return;
    let disposed = false;
    let api: BoardSceneApi | null = null;

    (async () => {
      const { mountBoardScene } = await import("../scene/boardScene");
      if (disposed) return;
      // react-native-web: a View ref IS its backing DOM element.
      const el = hostRef.current as unknown as HTMLElement | null;
      if (!el) return;
      api = mountBoardScene(el, {
        cameraMode,
        interactive,
        onTileTap: (i) => tapRef.current?.(i),
        onMovingChange: (m) => movingRef.current?.(m),
      });
      apiRef.current = api;
      if (viewRef.current) api.update(viewRef.current);
    })();

    return () => {
      disposed = true;
      api?.dispose();
      apiRef.current = null;
    };
    // Mount config is intentionally initial-only; runtime changes go through
    // the imperative setters in the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    viewRef.current = view;
    if (view) apiRef.current?.update(view);
  }, [view]);

  useEffect(() => {
    apiRef.current?.setCameraMode(cameraMode);
  }, [cameraMode]);

  useEffect(() => {
    apiRef.current?.setInteractive(interactive);
  }, [interactive]);

  return <View ref={hostRef} style={[styles.host, style]} />;
}

const styles = StyleSheet.create({
  host: { flex: 1, minHeight: 320 },
});
