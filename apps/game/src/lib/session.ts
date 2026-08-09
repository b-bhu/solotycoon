/**
 * Session keys: sign once, play a whole match without wallet popups.
 *
 * The wallet authorizes a throwaway keypair (the "session signer") to act on
 * its behalf for THIS program only, until an expiry we choose. Gameplay
 * transactions are then signed locally by that key — no prompts.
 *
 * The session key is deliberately powerless outside the game: it cannot move
 * SOL, cannot sign for any other program, and dies at expiry. Its secret
 * lives in sessionStorage so it disappears when the tab closes.
 *
 * Seeds, accounts and args below mirror session-keys v3.1.1
 * (`create_session_v2` / `SessionTokenV2`).
 */
import {
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
  VersionedTransaction,
} from "@solana/web3.js";

import { baseConnection, PROGRAM_ID } from "./solana";
import type { GameWallet } from "./wallet";

export const SESSION_KEYS_PROGRAM_ID = new PublicKey(
  "KeyspM2ssCJbqUhQ4k7sveSiY4WjnYsrXkC8oDbwde5",
);

/** Anchor discriminator for the `create_session_v2` global instruction. */
const CREATE_SESSION_V2_IX = Uint8Array.from([223, 233, 108, 7, 65, 194, 235, 38]);

/** How long a session stays valid. Comfortably longer than a match, short
 *  enough that a leaked key expires on its own. */
const SESSION_HOURS = 2;

/** Lamports transferred to the session signer so it can pay ER fees. */
const SESSION_TOPUP = 10_000_000; // 0.01 SOL

const storageKey = (authority: PublicKey) => `solotycoon-session-${authority.toBase58()}`;

export function sessionTokenPda(sessionSigner: PublicKey, authority: PublicKey): PublicKey {
  return PublicKey.findProgramAddressSync(
    [
      Buffer.from("session_token_v2"),
      PROGRAM_ID.toBuffer(),
      sessionSigner.toBuffer(),
      authority.toBuffer(),
    ],
    SESSION_KEYS_PROGRAM_ID,
  )[0];
}

export interface GameSession {
  /** Signs gameplay transactions locally, with no wallet prompt. */
  signer: Keypair;
  /** The on-chain token proving this signer may act for the wallet. */
  token: PublicKey;
  /** Wallet that authorized the session. */
  authority: PublicKey;
  expiresAt: number;
}

interface StoredSession {
  secretKey: number[];
  expiresAt: number;
}

function loadStored(authority: PublicKey): GameSession | null {
  const raw = globalThis.sessionStorage?.getItem(storageKey(authority));
  if (!raw) return null;
  try {
    const { secretKey, expiresAt } = JSON.parse(raw) as StoredSession;
    // Treat a session near expiry as already gone — better to renew early
    // than to have a move rejected mid-turn.
    if (expiresAt * 1000 < Date.now() + 60_000) return null;
    const signer = Keypair.fromSecretKey(Uint8Array.from(secretKey));
    return {
      signer,
      token: sessionTokenPda(signer.publicKey, authority),
      authority,
      expiresAt,
    };
  } catch {
    return null;
  }
}

function store(authority: PublicKey, signer: Keypair, expiresAt: number): void {
  const payload: StoredSession = { secretKey: Array.from(signer.secretKey), expiresAt };
  globalThis.sessionStorage?.setItem(storageKey(authority), JSON.stringify(payload));
}

/** SessionTokenV2 layout: 8 discriminator, then authority, target_program,
 *  session_signer, fee_payer, valid_until. */
const TOKEN_TARGET_PROGRAM_OFFSET = 8 + 32;

/**
 * True when the token is on chain AND actually usable by this program.
 *
 * Existence alone is not enough. The token's address is derived from the
 * target program, so a token minted against a previous deployment still
 * resolves to a valid-looking account — but the program re-derives the PDA
 * with its own id, gets a different address, and rejects the roll with
 * "Invalid session token". Checking the stored target program catches that
 * before it reaches the chain.
 */
async function tokenUsable(token: PublicKey): Promise<boolean> {
  const info = await baseConnection.getAccountInfo(token, "confirmed");
  if (!info) return false;
  const target = new PublicKey(
    info.data.subarray(TOKEN_TARGET_PROGRAM_OFFSET, TOKEN_TARGET_PROGRAM_OFFSET + 32),
  );
  return target.equals(PROGRAM_ID);
}

function createSessionIx(
  sessionSigner: PublicKey,
  authority: PublicKey,
  token: PublicKey,
  validUntil: number,
): TransactionInstruction {
  // Anchor args for create_session_v2, in declaration order:
  //   top_up: Option<bool>, valid_until: Option<i64>, lamports: Option<u64>
  // Each Option is a 1-byte tag (0 = None, 1 = Some) followed by the value
  // only when present. Encoding the tag but omitting/misplacing a value
  // silently shifts every later field — which is how valid_until once
  // decoded as a nonsense timestamp.
  const data = Buffer.alloc(8 + (1 + 1) + (1 + 8) + (1 + 8));
  let o = 0;
  Buffer.from(CREATE_SESSION_V2_IX).copy(data, o);
  o += 8;
  data.writeUInt8(1, o++); // Some(top_up)
  data.writeUInt8(1, o++); // true — fund the session signer
  data.writeUInt8(1, o++); // Some(valid_until)
  data.writeBigInt64LE(BigInt(validUntil), o);
  o += 8;
  data.writeUInt8(1, o++); // Some(lamports)
  data.writeBigUInt64LE(BigInt(SESSION_TOPUP), o);
  o += 8;

  return new TransactionInstruction({
    programId: SESSION_KEYS_PROGRAM_ID,
    keys: [
      { pubkey: token, isSigner: false, isWritable: true },
      { pubkey: sessionSigner, isSigner: true, isWritable: true },
      { pubkey: authority, isSigner: true, isWritable: true }, // fee_payer
      { pubkey: authority, isSigner: true, isWritable: false }, // authority
      { pubkey: PROGRAM_ID, isSigner: false, isWritable: false }, // target_program
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data: data.subarray(0, o),
  });
}

/**
 * Returns a usable session, reusing a stored one when possible. Prompts the
 * wallet exactly once when a new session must be created.
 */
export async function ensureSession(wallet: GameWallet): Promise<GameSession> {
  const authority = wallet.publicKey;

  const cached = loadStored(authority);
  if (cached && (await tokenUsable(cached.token))) return cached;

  const signer = Keypair.generate();
  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_HOURS * 3600;
  const token = sessionTokenPda(signer.publicKey, authority);

  const tx = new Transaction().add(createSessionIx(signer.publicKey, authority, token, expiresAt));
  tx.feePayer = authority;
  tx.recentBlockhash = (await baseConnection.getLatestBlockhash("confirmed")).blockhash;
  // The session signer co-signs to prove ownership of the new key; the
  // wallet signs as authority and fee payer (this is the one prompt).
  tx.partialSign(signer);
  const signed = await wallet.signTransaction(tx);
  const sig = await baseConnection.sendRawTransaction(signed.serialize());
  await baseConnection.confirmTransaction(sig, "confirmed");

  store(authority, signer, expiresAt);
  return { signer, token, authority, expiresAt };
}

/** Signs with the session key — never prompts. */
export function sessionSignTransaction<T extends Transaction | VersionedTransaction>(
  session: GameSession,
  tx: T,
): T {
  if (tx instanceof VersionedTransaction) {
    tx.sign([session.signer]);
  } else {
    tx.partialSign(session.signer);
  }
  return tx;
}

/** A GameWallet backed by the session key: same interface, zero prompts. */
export function sessionWallet(session: GameSession): GameWallet {
  return {
    publicKey: session.signer.publicKey,
    async signTransaction(tx) {
      return sessionSignTransaction(session, tx);
    },
    async signAllTransactions(txs) {
      return txs.map((tx) => sessionSignTransaction(session, tx));
    },
  };
}
