/**
 * Reproduce the session-key roll outside the browser: create a game, add a
 * bot, start, delegate, mint a session, then roll with the session key.
 */
import * as anchor from "@coral-xyz/anchor";
import { BN, Program } from "@coral-xyz/anchor";
import {
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

import idl from "../target/idl/solotycoon.json" with { type: "json" };

const BASE_RPC = "https://rpc.magicblock.app/devnet";
const ROUTER = "https://devnet-router.magicblock.app/";
const SESSION_PROGRAM = new PublicKey("KeyspM2ssCJbqUhQ4k7sveSiY4WjnYsrXkC8oDbwde5");
const CREATE_SESSION_V2_IX = Uint8Array.from([223, 233, 108, 7, 65, 194, 235, 38]);

const kp = Keypair.fromSecretKey(
  new Uint8Array(JSON.parse(readFileSync(join(homedir(), ".config/solana/id.json"), "utf8"))),
);
const wallet = new anchor.Wallet(kp);
const base = new Connection(BASE_RPC, "confirmed");
const provider = new anchor.AnchorProvider(base, wallet, { commitment: "confirmed" });
const program = new Program(idl as anchor.Idl, provider);
const PROGRAM_ID = program.programId;

const enumName = (v: object) => Object.keys(v)[0];

async function delegationStatus(acc: PublicKey) {
  const r = await fetch(ROUTER, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getDelegationStatus", params: [acc.toBase58()] }),
  });
  return (await r.json()).result ?? { isDelegated: false };
}

function sessionPda(signer: PublicKey, authority: PublicKey) {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("session_token_v2"), PROGRAM_ID.toBuffer(), signer.toBuffer(), authority.toBuffer()],
    SESSION_PROGRAM,
  )[0];
}

function createSessionIx(signer: PublicKey, authority: PublicKey, token: PublicKey, validUntil: number) {
  const data = Buffer.alloc(8 + 2 + 9 + 9);
  let o = 0;
  Buffer.from(CREATE_SESSION_V2_IX).copy(data, o); o += 8;
  data.writeUInt8(1, o++); data.writeUInt8(1, o++);
  data.writeUInt8(1, o++); data.writeBigInt64LE(BigInt(validUntil), o); o += 8;
  data.writeUInt8(1, o++); data.writeBigUInt64LE(BigInt(10_000_000), o); o += 8;
  return new TransactionInstruction({
    programId: SESSION_PROGRAM,
    keys: [
      { pubkey: token, isSigner: false, isWritable: true },
      { pubkey: signer, isSigner: true, isWritable: true },
      { pubkey: authority, isSigner: true, isWritable: true },
      { pubkey: authority, isSigner: true, isWritable: false },
      { pubkey: PROGRAM_ID, isSigner: false, isWritable: false },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data: data.subarray(0, o),
  });
}

async function main() {
  const gameId = new BN(Date.now());
  const [game] = PublicKey.findProgramAddressSync(
    [Buffer.from("game"), kp.publicKey.toBuffer(), gameId.toArrayLike(Buffer, "le", 8)],
    PROGRAM_ID,
  );
  console.log("game", game.toBase58());

  await (program.methods as any).createGame(gameId).accountsPartial({ game, creator: kp.publicKey }).rpc();
  console.log("✓ created");
  await (program.methods as any).addBot().accountsPartial({ game, creator: kp.publicKey }).rpc();
  await (program.methods as any).startGame().accountsPartial({ game, creator: kp.publicKey }).rpc();
  await (program.methods as any).delegateGame(gameId).accountsPartial({ payer: kp.publicKey, game }).rpc();
  console.log("✓ started + delegated");

  // Mint session on the BASE layer (session token is not a delegated account).
  const signer = Keypair.generate();
  const validUntil = Math.floor(Date.now() / 1000) + 7200;
  const token = sessionPda(signer.publicKey, kp.publicKey);
  const tx = new Transaction().add(createSessionIx(signer.publicKey, kp.publicKey, token, validUntil));
  tx.feePayer = kp.publicKey;
  tx.recentBlockhash = (await base.getLatestBlockhash("confirmed")).blockhash;
  tx.partialSign(signer);
  const signed = await wallet.signTransaction(tx);
  const sig = await base.sendRawTransaction(signed.serialize());
  await base.confirmTransaction(sig, "confirmed");
  console.log("✓ session token minted:", token.toBase58());

  // Wait for ER routing, then roll with the SESSION key.
  let st: any = { isDelegated: false };
  for (let i = 0; i < 12 && !st.isDelegated; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    st = await delegationStatus(game);
  }
  console.log("ER:", st.fqdn);

  const erConn = new Connection(st.fqdn, "confirmed");
  const sessionWallet = new anchor.Wallet(signer);
  const erProvider = new anchor.AnchorProvider(erConn, sessionWallet, {
    commitment: "confirmed",
    skipPreflight: true,
  });
  const erProgram = new Program(idl as anchor.Idl, erProvider);

  // Does the ER even see the session token account?
  const tokenOnEr = await erConn.getAccountInfo(token, "processed");
  console.log("session token visible on ER?", tokenOnEr !== null);
  const tokenOnBase = await base.getAccountInfo(token, "confirmed");
  console.log("session token on base?", tokenOnBase !== null);

  // Decode the raw session token: 8 disc + authority(32) + session_signer(32)
  // + target_program(32) + valid_until(i64)
  const rawTok = await base.getAccountInfo(token, "confirmed");
  if (rawTok) {
    const d = rawTok.data;
    console.log("TOKEN owner program:", rawTok.owner.toBase58());
    console.log("TOKEN len:", d.length);
    console.log("  field@8 :", new PublicKey(d.subarray(8, 40)).toBase58());
    console.log("  field@40:", new PublicKey(d.subarray(40, 72)).toBase58());
    console.log("  field@72:", new PublicKey(d.subarray(72, 104)).toBase58());
    console.log("  fee_payer@104:", new PublicKey(d.subarray(104, 136)).toBase58());
    console.log("  valid_until@136:", Number(d.readBigInt64LE(136)), "now:", Math.floor(Date.now()/1000));
    console.log("  (authority should be", kp.publicKey.toBase58(), ")");
    console.log("  (signer should be   ", signer.publicKey.toBase58(), ")");
    console.log("  (target should be   ", PROGRAM_ID.toBase58(), ")");
  }

  const before = await (erProgram.account as any).game.fetch(game, "processed");
  console.log("phase before:", enumName(before.phase), "turn:", before.turn);
  console.log("seat[turn].player:", before.seats[before.turn].player.toBase58());
  console.log("seat[turn].kind:  ", enumName(before.seats[before.turn].kind));
  console.log("wallet (authority):", kp.publicKey.toBase58());
  console.log("session signer:    ", signer.publicKey.toBase58());
  console.log("match?", before.seats[before.turn].player.toBase58() === kp.publicKey.toBase58());

  try {
    const s = await (erProgram.methods as any)
      .rollDice()
      .accountsPartial({
        game,
        payer: signer.publicKey,
        player: kp.publicKey,
        sessionToken: token,
      })
      .rpc();
    console.log("✅ SESSION ROLL SUCCEEDED:", s);
  } catch (e: any) {
    console.log("❌ SESSION ROLL FAILED:", e.message);
    if (e.logs) console.log("LOGS:\n" + e.logs.join("\n"));
    // Build + simulate manually to surface the real program error.
    try {
      const ix = await (erProgram.methods as any)
        .rollDice()
        .accountsPartial({ game, payer: signer.publicKey, player: kp.publicKey, sessionToken: token })
        .instruction();
      console.log("IX KEYS SENT:");
      ix.keys.forEach((k: any, n: number) =>
        console.log(" ", n, k.pubkey.toBase58(), k.isSigner ? "signer" : "", k.isWritable ? "writable" : ""));
      console.log("  (game should be", game.toBase58(), ")");
      const t = new Transaction().add(ix);
      t.feePayer = signer.publicKey;
      t.recentBlockhash = (await erConn.getLatestBlockhash("confirmed")).blockhash;
      t.sign(signer);
      const sim = await erConn.simulateTransaction(t);
      console.log("SIM err:", JSON.stringify(sim.value.err));
      console.log("SIM logs:\n" + (sim.value.logs ?? []).join("\n"));
      // Is the ER running the build that contains our DBG marker?
      const erProg = await erConn.getAccountInfo(PROGRAM_ID, "confirmed");
      console.log("ER sees program? ", erProg !== null, "len:", erProg?.data.length);
      const baseProg = await base.getAccountInfo(PROGRAM_ID, "confirmed");
      console.log("base program len:", baseProg?.data.length);
    } catch (e2: any) {
      console.log("simulate threw:", e2.message);
    }
  }
}

main().catch((e) => {
  console.error("fatal:", e.message);
  if (e.logs) console.error(e.logs.slice(-10).join("\n"));
  process.exit(1);
});
