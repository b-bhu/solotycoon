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

import { boardForTheme, seatLabel, themeFromGameId } from "../lib/board";
import {
  baseConnection,
  BASE_RPC,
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

/** How many recent transactions the on-screen ledger keeps. */
const TX_LOG_LIMIT = 8;

/** One transaction this client sent, for the on-screen ledger. */
export interface GameTx {
  /** The instruction, in human terms ("Roll dice"). */
  label: string;
  signature: string;
  /** Rollup transactions have their own explorer; base-layer ones don't. */
  onEr: boolean;
}

/** Instruction name → what to call it on screen. */
const TX_LABELS: Record<string, string> = {
  rollDice: "Roll dice",
  buyProperty: "Buy property",
  endTurn: "End turn",
  payBail: "Pay bail",
  playBotTurn: "Bot turn",
  forceSkip: "Force skip",
  settleGame: "Settle to Solana",
  addBot: "Add bot",
  startGame: "Start game",
};

const txLabel = (method: string) => TX_LABELS[method] ?? method;

function narrate(prev: GameState | null, next: GameState): string[] {
  const lines: string[] = [];
  if (!prev) return lines;

  const BOARD = boardForTheme(themeFromGameId(next.gameId));
  const seatName = (i: number) => seatLabel(i, enumName(next.seats[i].kind) === "bot");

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
  const [txs, setTxs] = useState<GameTx[]>([]);

  /** Records a landed transaction for the on-screen ledger. Newest first,
   *  capped — this is a live ticker, not a full history. */
  const recordTx = useCallback((label: string, signature: string, er: boolean) => {
    setTxs((old) => [{ label, signature, onEr: er }, ...old].slice(0, TX_LOG_LIMIT));
  }, []);

  const programRef = useRef<Program | null>(null);
  const prevStateRef = useRef<GameState | null>(null);
  const lastCrankRef = useRef(0);
  // The session key signs gameplay locally, so rolls/buys/cranks never
  // prompt the wallet. Created lazily on the first action of a match.
  const sessionRef = useRef<GameSession | null>(null);
  const [sessionReady, setSessionReady] = useState(false);

  /**
   * A program that can actually sign, on the connection we're subscribed to.
   *
   * `programRef` is built by the subscription effect, which deliberately does
   * not re-run when the wallet changes — re-subscribing on every connect
   * would tear down the account listener. So when a visitor connects after
   * the page loaded, that ref still holds the read-only program. Wallet-level
   * actions rebuild against the live connection instead of trusting it.
   */
  const walletProgram = useCallback((): Program | null => {
    const program = programRef.current;
    if (!program || !wallet) return program;
    return makeProgram(program.provider.connection, wallet);
  }, [wallet]);

  /** Session-backed program for gameplay; falls back to the wallet program
   *  if a session couldn't be created (the game stays playable, with
   *  prompts, rather than breaking). */
  const gameplayProgram = useCallback(async (): Promise<Program | null> => {
    const program = walletProgram();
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
  }, [wallet, walletProgram]);

  const applyUpdate = useCallback((next: GameState) => {
    setFeed((old) => [...narrate(prevStateRef.current, next), ...old].slice(0, 12));
    prevStateRef.current = next;
    setState(next);
  }, []);

  // Where the game currently lives. Resolved by its own effect, so the
  // subscription below has a settled answer rather than discovering it
  // mid-flight — see the note on the subscription effect.
  const [route, setRoute] = useState<{ url: string; onEr: boolean } | null>(null);

  const resolveRoute = useCallback(async () => {
    // A failed router call is unknown, NOT undelegated. Treating it as
    // undelegated points the client at the base layer, where a delegated
    // game is owned by MagicBlock's delegation program — every action then
    // fails with "owned by a different program than expected". Leaving the
    // route unset instead keeps the last good answer and retries.
    const status = await getDelegationStatus(pda).catch(() => null);
    if (!status) return null;

    const fqdn = "fqdn" in status ? status.fqdn : undefined;
    const next =
      status.isDelegated && fqdn ? { url: fqdn, onEr: true } : { url: BASE_RPC, onEr: false };
    setRoute((prev) => (prev?.url === next.url ? prev : next));
    return next;
  }, [pda.toBase58()]);

  useEffect(() => {
    void resolveRoute();
    // Keep checking: a game in the lobby moves to the ER at start, and a
    // finished one comes back after settlement.
    const poll = setInterval(() => void resolveRoute(), 3_000);
    return () => clearInterval(poll);
  }, [resolveRoute]);

  // Subscription lifecycle. Keyed on the resolved route, so exactly one
  // subscription exists per layer and `programRef` can never be left holding
  // a program for the layer we are no longer on.
  useEffect(() => {
    if (!route) return;
    let disposed = false;
    let subId: number | null = null;

    const connection = route.onEr ? new Connection(route.url, "confirmed") : baseConnection;
    const program = wallet ? makeProgram(connection, wallet) : readOnlyProgram();
    programRef.current = program;
    setOnEr(route.onEr);

    (async () => {
      const info = await connection.getAccountInfo(pda, "processed");
      if (disposed || !info) return;
      applyUpdate(program.coder.accounts.decode("game", info.data) as GameState);
    })().catch((e) => setError(String(e)));

    subId = connection.onAccountChange(
      pda,
      (account) => {
        applyUpdate(program.coder.accounts.decode("game", account.data) as GameState);
      },
      "processed",
    );

    return () => {
      disposed = true;
      if (subId !== null) connection.removeAccountChangeListener(subId).catch(() => {});
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pda.toBase58(), route?.url, route?.onEr, wallet]);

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
        const program = useSession ? await gameplayProgram() : walletProgram();
        if (!program) return;

        const finalAccounts = useSession
          ? {
              ...accounts,
              payer: sessionRef.current?.signer.publicKey ?? wallet.publicKey,
              sessionToken: sessionRef.current?.token ?? null,
            }
          : accounts;

        const sig = await (program.methods as any)
          [method](...args)
          .accountsPartial(finalAccounts)
          .rpc();
        recordTx(txLabel(method), sig, onEr);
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
    [wallet, gameplayProgram, walletProgram, recordTx, onEr],
  );

  /**
   * Seat the bots, start the match, and hand it to the ER — all in ONE
   * transaction.
   *
   * Bots are chosen locally in the lobby and only committed here, so setting
   * up a table costs the creator a single signature instead of one per bot.
   * That also makes "remove bot" free: an un-sent seat is just local state.
   *
   * Atomicity is required, not just nice. `delegate_game` re-reads the
   * account and requires status == Active, so sending these separately races
   * — the delegate can reach the validator before the start confirms and
   * fails with "Game is not active". Instructions in one transaction execute
   * in order against the same state, so the race cannot happen, and any
   * failure leaves the game untouched in the lobby.
   */
  const startAndDelegate = useCallback(
    async (creator: PublicKey, gameId: BN, botsToAdd: number) => {
      const program = walletProgram();
      if (!program || !wallet) return;
      setBusy(true);
      setError(null);
      try {
        const ixs = [];
        for (let i = 0; i < botsToAdd; i++) {
          ixs.push(
            await (program.methods as any)
              .addBot()
              .accountsPartial({ game: pda, creator })
              .instruction(),
          );
        }
        ixs.push(
          await (program.methods as any)
            .delegateGame(gameId)
            .accountsPartial({ payer: creator, game: pda })
            .instruction(),
        );

        const sig = await (program.methods as any)
          .startGame()
          .accountsPartial({ game: pda, creator })
          // add_bot instructions must run BEFORE start_game, which is why the
          // bots go in pre-instructions and only the delegation goes after.
          .preInstructions(ixs.slice(0, botsToAdd))
          .postInstructions(ixs.slice(botsToAdd))
          .rpc();
        recordTx("Start game", sig, false);

        // delegateGame just moved this account to the ER, but the router
        // (and our route state) don't know that yet — the passive 3s poll
        // would leave the very next roll aimed at the base layer, where the
        // account is now owned by the delegation program. Chase the flip
        // here instead of waiting on it.
        for (let i = 0; i < 10; i++) {
          const next = await resolveRoute();
          if (next?.onEr) break;
          await new Promise((r) => setTimeout(r, 300));
        }
      } catch (e) {
        logTxError("startAndDelegate", e);
        setError(describeTxError(e));
        throw e;
      } finally {
        setBusy(false);
      }
    },
    [wallet, pda, walletProgram, recordTx, resolveRoute],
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
          const sig = await (crankProgram.methods as any)
            .playBotTurn()
            .accountsPartial({ game: pda, cranker })
            .rpc();
          recordTx(txLabel("playBotTurn"), sig, true);
        } else if (!isBot && deadlineBlown) {
          lastCrankRef.current = Date.now();
          const sig = await (crankProgram.methods as any)
            .forceSkip()
            .accountsPartial({ game: pda, cranker })
            .rpc();
          recordTx(txLabel("forceSkip"), sig, true);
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
  }, [state ? enumName(state.status) : "none", pda.toBase58(), wallet, gameplayProgram, recordTx]);

  return { state, feed, txs, onEr, busy, error, send, startAndDelegate, sessionReady };
}
