/**
 * The multiplayer heart of the client. One hook that:
 *  - subscribes to the game account (base layer in lobby, ER once delegated)
 *  - keeps a decoded GameState in React state
 *  - narrates state diffs into an event feed
 *  - auto-cranks bot turns and force-skips blown deadlines
 */
import { BN, Program } from "@coral-xyz/anchor";
import { Connection, PublicKey } from "@solana/web3.js";
import { useCallback, useEffect, useRef, useState } from "react";

import { boardForTheme, SEAT_NAMES, themeFromGameId } from "../lib/board";
import {
  baseConnection,
  enumName,
  GameState,
  getDelegationStatus,
  makeProgram,
  readOnlyProgram,
  UNOWNED,
} from "../lib/solana";
import { ensureSession, sessionWallet, type GameSession } from "../lib/session";
import { describeTxError, logTxError } from "../lib/txError";
import { GameWallet } from "../lib/wallet";

const CRANK_COOLDOWN_MS = 1_500;

function narrate(prev: GameState | null, next: GameState): string[] {
  const lines: string[] = [];
  if (!prev) return lines;

  const BOARD = boardForTheme(themeFromGameId(next.gameId));
  const seatName = (i: number) =>
    enumName(next.seats[i].kind) === "bot" ? `Bot ${i + 1}` : SEAT_NAMES[i];

  if (
    prev.lastRoll[0] !== next.lastRoll[0] ||
    prev.lastRoll[1] !== next.lastRoll[1] ||
    prev.turn !== next.turn
  ) {
    const roller = prev.turn;
    const [d1, d2] = next.lastRoll;
    if (d1 > 0 && (prev.lastRoll[0] !== d1 || prev.lastRoll[1] !== d2)) {
      const tile = BOARD[next.seats[roller].position];
      lines.push(`${seatName(roller)} rolled ${d1}+${d2} → ${tile.name}`);
    }
  }

  next.board.forEach((tile, i) => {
    if (prev.board[i].owner !== tile.owner && tile.owner !== UNOWNED) {
      lines.push(`${seatName(tile.owner)} bought ${BOARD[i].name} for $${BOARD[i].price}`);
    }
  });

  next.seats.forEach((seat, i) => {
    if (enumName(seat.kind) === "empty") return;
    const delta = seat.balance.toNumber() - prev.seats[i].balance.toNumber();
    const prevTile = prev.board.findIndex((t, j) => prev.board[j].owner !== next.board[j].owner);
    if (delta !== 0 && prevTile === -1) {
      lines.push(`${seatName(i)} ${delta > 0 ? "received" : "paid"} $${Math.abs(delta)}`);
    }
    if (!prev.seats[i].bankrupt && seat.bankrupt) {
      lines.push(`💥 ${seatName(i)} is BANKRUPT`);
    }
    if (!prev.seats[i].inJail && seat.inJail) {
      lines.push(`🚔 ${seatName(i)} went to jail`);
    }
  });

  if (enumName(prev.status) !== "ended" && enumName(next.status) === "ended") {
    lines.push(`🏆 ${seatName(next.winner)} WINS the game!`);
  }
  return lines;
}

export function useGame(pda: PublicKey, wallet: GameWallet | null) {
  const [state, setState] = useState<GameState | null>(null);
  const [feed, setFeed] = useState<string[]>([]);
  const [onEr, setOnEr] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const programRef = useRef<Program | null>(null);
  const prevStateRef = useRef<GameState | null>(null);
  const lastCrankRef = useRef(0);
  // The session key signs gameplay locally, so rolls/buys/cranks never
  // prompt the wallet. Created lazily on the first action of a match.
  const sessionRef = useRef<GameSession | null>(null);
  const [sessionReady, setSessionReady] = useState(false);

  /** Session-backed program for gameplay; falls back to the wallet program
   *  if a session couldn't be created (the game stays playable, with
   *  prompts, rather than breaking). */
  const gameplayProgram = useCallback(async (): Promise<Program | null> => {
    const program = programRef.current;
    if (!program || !wallet) return program;
    if (!sessionRef.current) {
      try {
        sessionRef.current = await ensureSession(wallet);
        setSessionReady(true);
      } catch (e) {
        // Falling back to the wallet keeps the game playable, but it also
        // makes a broken session invisible: every move still works, just
        // with a prompt. Log loudly so the fallback can't hide a real bug.
        logTxError("ensureSession", e);
        setError(describeTxError(e));
        return program;
      }
    }
    return makeProgram(program.provider.connection, sessionWallet(sessionRef.current));
  }, [wallet]);

  const applyUpdate = useCallback((next: GameState) => {
    setFeed((old) => [...narrate(prevStateRef.current, next), ...old].slice(0, 12));
    prevStateRef.current = next;
    setState(next);
  }, []);

  // Subscription lifecycle: find the right connection, subscribe, and
  // re-check routing whenever the game transitions (start → delegated).
  useEffect(() => {
    let disposed = false;
    let subId: number | null = null;
    let connection: Connection | null = null;

    async function connect() {
      const status = await getDelegationStatus(pda).catch(() => ({ isDelegated: false }));
      if (disposed) return;

      const fqdn = "fqdn" in status ? status.fqdn : undefined;
      const delegated = status.isDelegated && !!fqdn;
      connection = delegated ? new Connection(fqdn!, "confirmed") : baseConnection;
      setOnEr(delegated);
      const program = wallet ? makeProgram(connection, wallet) : readOnlyProgram();
      programRef.current = program;

      const info = await connection.getAccountInfo(pda, "processed");
      if (disposed) return;
      if (info) applyUpdate(program.coder.accounts.decode("game", info.data) as GameState);

      subId = connection.onAccountChange(
        pda,
        (account) => {
          applyUpdate(program.coder.accounts.decode("game", account.data) as GameState);
        },
        "processed",
      );
    }

    connect().catch((e) => setError(String(e)));

    // Poll routing until the game reaches the ER (start_game → delegate).
    const routingPoll = setInterval(async () => {
      if (disposed || onEr) return;
      const status = await getDelegationStatus(pda).catch(() => null);
      if (status?.isDelegated && !disposed) {
        if (subId !== null && connection) {
          await connection.removeAccountChangeListener(subId).catch(() => {});
          subId = null;
        }
        connect().catch((e) => setError(String(e)));
      }
    }, 3_000);

    return () => {
      disposed = true;
      clearInterval(routingPoll);
      if (subId !== null && connection) {
        connection.removeAccountChangeListener(subId).catch(() => {});
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pda.toBase58(), onEr]);

  /** Instructions that accept a session key. Everything else (creating a
   *  table, starting it, delegating) is a wallet-level act and keeps its
   *  prompt on purpose. */
  const SESSION_METHODS = new Set(["rollDice", "buyProperty", "endTurn", "payBail"]);

  const send = useCallback(
    async (method: string, accounts: Record<string, PublicKey>, args: unknown[] = []) => {
      if (!wallet) return;
      setBusy(true);
      setError(null);
      try {
        const useSession = SESSION_METHODS.has(method);
        const program = useSession ? await gameplayProgram() : programRef.current;
        if (!program) return;

        const finalAccounts = useSession
          ? {
              ...accounts,
              payer: sessionRef.current?.signer.publicKey ?? wallet.publicKey,
              sessionToken: sessionRef.current?.token ?? null,
            }
          : accounts;

        await (program.methods as any)[method](...args).accountsPartial(finalAccounts).rpc();
      } catch (e) {
        // `.message` is unreliable here — see describeTxError. The console
        // gets the full logs; the UI gets the program's own reason.
        logTxError(method, e);
        setError(describeTxError(e));
        throw e;
      } finally {
        setBusy(false);
      }
    },
    [wallet, gameplayProgram],
  );

  /**
   * Start the match and hand it to the ER in ONE transaction.
   *
   * These must be atomic. `delegate_game` re-reads the account and requires
   * status == Active, so sending them as two transactions races: the second
   * can reach the validator before the first is confirmed and fails with
   * "Game is not active". Two instructions in one transaction execute in
   * order against the same state, so the race cannot happen — and a failure
   * leaves the game in the lobby rather than started-but-undelegated.
   */
  const startAndDelegate = useCallback(
    async (creator: PublicKey, gameId: BN) => {
      const program = programRef.current;
      if (!program || !wallet) return;
      setBusy(true);
      setError(null);
      try {
        await (program.methods as any)
          .startGame()
          .accountsPartial({ game: pda, creator })
          .postInstructions([
            await (program.methods as any)
              .delegateGame(gameId)
              .accountsPartial({ payer: creator, game: pda })
              .instruction(),
          ])
          .rpc();
      } catch (e) {
        logTxError("startAndDelegate", e);
        setError(describeTxError(e));
        throw e;
      } finally {
        setBusy(false);
      }
    },
    [wallet, pda],
  );

  // Auto-crank: bot turns and blown deadlines. Every connected client does
  // this; collisions are harmless (one lands, the rest fail silently).
  useEffect(() => {
    if (!state || enumName(state.status) !== "active") return;
    const timer = setInterval(async () => {
      const program = programRef.current;
      if (!program || !wallet) return; // spectators observe, they don't crank
      if (Date.now() - lastCrankRef.current < CRANK_COOLDOWN_MS) return;
      const current = prevStateRef.current;
      if (!current || enumName(current.status) !== "active") return;

      const seat = current.seats[current.turn];
      const isBot = enumName(seat.kind) === "bot";
      const phase = enumName(current.phase);
      const deadlineBlown = Date.now() / 1000 > current.turnDeadline.toNumber() + 2;

      try {
        // Cranks are permissionless, so the session key can sign them —
        // which is what stops "watching the bots" from prompting the wallet.
        const cranker = sessionRef.current
          ? sessionRef.current.signer.publicKey
          : wallet.publicKey;
        const crankProgram = sessionRef.current ? await gameplayProgram() : program;
        if (!crankProgram) return;

        if (isBot && phase === "awaitingRoll") {
          lastCrankRef.current = Date.now();
          await (crankProgram.methods as any)
            .playBotTurn()
            .accountsPartial({ game: pda, cranker })
            .rpc();
        } else if (!isBot && deadlineBlown) {
          lastCrankRef.current = Date.now();
          await (crankProgram.methods as any)
            .forceSkip()
            .accountsPartial({ game: pda, cranker })
            .rpc();
        }
      } catch (e) {
        // Losing the race to another client is normal and expected, so this
        // never surfaces in the UI. It still gets logged: a bot that stops
        // taking its turn is otherwise completely silent, and "the game is
        // stuck" is not a debuggable report.
        logTxError("crank", e);
      }
    }, 1_000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state ? enumName(state.status) : "none", pda.toBase58(), wallet, gameplayProgram]);

  return { state, feed, onEr, busy, error, send, startAndDelegate, sessionReady };
}
