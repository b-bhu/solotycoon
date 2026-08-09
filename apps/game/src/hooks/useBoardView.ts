/**
 * Adapter from decoded on-chain GameState to the scene's BoardView contract.
 * Pure translation — no fetching, no scene knowledge beyond types.ts.
 */
import { PublicKey } from "@solana/web3.js";
import { useMemo } from "react";

import { seatLabel, themeFromGameId } from "../lib/board";
import { enumName, GameState, UNOWNED } from "../lib/solana";
import type { BoardView, SeatView } from "../scene/types";

const shortKey = (key: PublicKey) => {
  const s = key.toBase58();
  return `${s.slice(0, 4)}…${s.slice(-4)}`;
};

export function buildBoardView(state: GameState, myKey: PublicKey | null): BoardView {
  const seats: SeatView[] = state.seats.map((seat, i) => {
    const kind = enumName(seat.kind);
    const isMe = kind === "human" && !!myKey && seat.player.equals(myKey);
    return {
      occupied: kind !== "empty",
      isBot: kind === "bot",
      // Remote humans show their address; bots and the local player get names.
      name:
        kind === "human" && !isMe ? shortKey(seat.player) : seatLabel(i, kind === "bot", isMe),
      colorIndex: i,
      tile: seat.position,
      balance: seat.balance.toNumber(),
      inJail: seat.inJail,
      bankrupt: seat.bankrupt,
    };
  });

  const status = enumName(state.status) as BoardView["status"];
  const [d1, d2] = state.lastRoll;

  return {
    seats,
    owners: state.board.map((t) => (t.owner === UNOWNED ? null : t.owner)),
    levels: state.board.map((t) => t.level),
    status,
    phase: enumName(state.phase) as BoardView["phase"],
    turn: state.turn,
    lastRoll: d1 > 0 ? [d1, d2] : null,
    winner: status === "ended" ? state.winner : null,
    deadlineTs: state.turnDeadline.toNumber(),
    round: state.round,
    themeId: themeFromGameId(state.gameId),
  };
}

export function useBoardView(state: GameState | null, myKey: PublicKey | null): BoardView | null {
  return useMemo(
    () => (state ? buildBoardView(state, myKey) : null),
    [state, myKey?.toBase58()],
  );
}
