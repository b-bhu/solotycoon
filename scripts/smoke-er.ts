/**
 * End-to-end smoke test against live devnet + MagicBlock Ephemeral Rollup.
 *
 * Flow: create lobby + 3 bots on base layer → start + delegate → play the
 * whole match through the ER (bot cranks + our own human turns) → settle →
 * verify the final state landed back on the base layer, undelegated.
 *
 * Run: pnpm smoke:er
 */
import * as anchor from "@coral-xyz/anchor";
import { BN, Program } from "@coral-xyz/anchor";
import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

import idl from "../target/idl/solotycoon.json" with { type: "json" };

const BASE_RPC = "https://api.devnet.solana.com";
const ROUTER = "https://devnet-router.magicblock.app/";
const MAX_ACTIONS = 600;

function loadKeypair(): Keypair {
  const path = join(homedir(), ".config/solana/id.json");
  return Keypair.fromSecretKey(new Uint8Array(JSON.parse(readFileSync(path, "utf8"))));
}

type DelegationStatus = { isDelegated: boolean; fqdn?: string };

async function getDelegationStatus(account: PublicKey): Promise<DelegationStatus> {
  const response = await fetch(ROUTER, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "getDelegationStatus",
      params: [account.toBase58()],
    }),
  });
  const body = (await response.json()) as { result?: DelegationStatus; error?: { message: string } };
  if (body.error) throw new Error(body.error.message);
  return body.result!;
}

const enumName = (value: object): string => Object.keys(value)[0];

async function main() {
  const keypair = loadKeypair();
  const wallet = new anchor.Wallet(keypair);
  const baseConnection = new Connection(BASE_RPC, "confirmed");
  const baseProvider = new anchor.AnchorProvider(baseConnection, wallet, { commitment: "confirmed" });
  const baseProgram = new Program(idl as anchor.Idl, baseProvider);

  const gameId = new BN(Date.now());
  const [gamePda] = PublicKey.findProgramAddressSync(
    [Buffer.from("game"), keypair.publicKey.toBuffer(), gameId.toArrayLike(Buffer, "le", 8)],
    baseProgram.programId,
  );
  console.log(`game id ${gameId.toString()} · pda ${gamePda.toBase58()}`);

  // ── Base layer: lobby ────────────────────────────────────────────────
  console.log("create_game (base)...");
  await baseProgram.methods
    .createGame(gameId)
    .accountsPartial({ game: gamePda, creator: keypair.publicKey })
    .rpc();

  for (let i = 0; i < 3; i++) {
    console.log(`add_bot ${i + 1} (base)...`);
    await baseProgram.methods
      .addBot()
      .accountsPartial({ game: gamePda, creator: keypair.publicKey })
      .rpc();
  }

  console.log("start_game (base)...");
  await baseProgram.methods
    .startGame()
    .accountsPartial({ game: gamePda, creator: keypair.publicKey })
    .rpc();

  console.log("delegate_game (base)...");
  await baseProgram.methods
    .delegateGame(gameId)
    .accountsPartial({ payer: keypair.publicKey, game: gamePda })
    .rpc();

  // ── Router: find our ER ──────────────────────────────────────────────
  let status: DelegationStatus = { isDelegated: false };
  for (let i = 0; i < 10 && !status.isDelegated; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    status = await getDelegationStatus(gamePda);
  }
  if (!status.isDelegated || !status.fqdn) {
    throw new Error(`router never reported delegation: ${JSON.stringify(status)}`);
  }
  console.log(`delegated → ER at ${status.fqdn}`);

  const erConnection = new Connection(status.fqdn, "confirmed");
  const erProvider = new anchor.AnchorProvider(erConnection, wallet, {
    commitment: "confirmed",
    skipPreflight: true,
  });
  const erProgram = new Program(idl as anchor.Idl, erProvider);

  // ── Ephemeral rollup: play the whole match ───────────────────────────
  let actions = 0;
  const started = Date.now();
  for (; actions < MAX_ACTIONS; actions++) {
    const game = await (erProgram.account as any).game.fetch(gamePda, "processed");
    if (enumName(game.status) === "ended") break;

    const seat = game.seats[game.turn];
    const kind = enumName(seat.kind);
    const phase = enumName(game.phase);

    if (kind === "bot") {
      await erProgram.methods
        .playBotTurn()
        .accountsPartial({ game: gamePda, cranker: keypair.publicKey })
        .rpc();
    } else if (phase === "awaitingRoll") {
      await erProgram.methods
        .rollDice()
        .accountsPartial({ game: gamePda, player: keypair.publicKey })
        .rpc();
    } else {
      await erProgram.methods
        .buyProperty()
        .accountsPartial({ game: gamePda, player: keypair.publicKey })
        .rpc();
    }
  }
  const elapsed = ((Date.now() - started) / 1000).toFixed(1);

  const finalOnEr = await (erProgram.account as any).game.fetch(gamePda, "processed");
  if (enumName(finalOnEr.status) !== "ended") {
    throw new Error(`game did not finish within ${MAX_ACTIONS} actions`);
  }
  console.log(
    `match finished on ER: ${actions} transactions in ${elapsed}s · round ${finalOnEr.round} · winner seat ${finalOnEr.winner}`,
  );
  finalOnEr.seats.forEach((s: any, i: number) => {
    if (enumName(s.kind) === "empty") return;
    console.log(
      `  seat ${i} (${enumName(s.kind)}): $${s.balance.toString()}${s.bankrupt ? " BANKRUPT" : ""}${i === finalOnEr.winner ? "  ← WINNER" : ""}`,
    );
  });

  // ── Settle: commit + undelegate back to base ─────────────────────────
  console.log("settle_game (ER)...");
  await erProgram.methods
    .settleGame()
    .accountsPartial({ payer: keypair.publicKey, game: gamePda })
    .rpc();

  console.log("waiting for base-layer settlement...");
  for (let i = 0; i < 20; i++) {
    await new Promise((r) => setTimeout(r, 3000));
    const info = await baseConnection.getAccountInfo(gamePda);
    if (info && info.owner.equals(baseProgram.programId)) {
      const settled = await (baseProgram.account as any).game.fetch(gamePda);
      console.log(
        `SETTLED on base layer: status ${enumName(settled.status)} · winner seat ${settled.winner} · owner back to program ✓`,
      );
      return;
    }
  }
  throw new Error("account never returned to program ownership on base layer");
}

main().then(
  () => {
    console.log("✅ ER smoke test passed");
    process.exit(0);
  },
  (err) => {
    console.error("❌ smoke test failed:", err);
    process.exit(1);
  },
);
