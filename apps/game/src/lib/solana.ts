/**
 * Connection layer: base devnet + ephemeral rollup, with the MagicBlock
 * router telling us where a delegated game lives.
 */
import { Buffer } from "buffer";
import * as anchor from "@coral-xyz/anchor";
import { BN, Program } from "@coral-xyz/anchor";
import { Connection, PublicKey } from "@solana/web3.js";

import idl from "../idl/solotycoon.json";

export const BASE_RPC = "https://rpc.magicblock.app/devnet";
export const ROUTER = "https://devnet-router.magicblock.app/";

export const PROGRAM_ID = new PublicKey((idl as { address: string }).address);

export const baseConnection = new Connection(BASE_RPC, "confirmed");

import type { GameWallet } from "./wallet";

/** A Program with no signer — reads only. Lets the lobby and spectators
 *  render on-chain state before (or without) connecting a wallet. */
export function readOnlyProgram(): Program {
  const provider = new anchor.AnchorProvider(
    baseConnection,
    // AnchorProvider only touches the wallet when sending; reads never do.
    { publicKey: PublicKey.default } as never,
    { commitment: "confirmed" },
  );
  return new Program(idl as anchor.Idl, provider);
}

export function makeProgram(connection: Connection, wallet: GameWallet): Program {
  const provider = new anchor.AnchorProvider(connection, wallet, {
    commitment: "confirmed",
    // Preflight stays ON deliberately. Skipping it saves a round trip, but a
    // rejected transaction then comes back with no simulation logs, and
    // web3.js renders that as the useless string "Unknown action 'undefined'"
    // — which cost us hours once. A readable failure is worth the latency.
    skipPreflight: false,
  });
  return new Program(idl as anchor.Idl, provider);
}

export function gamePda(creator: PublicKey, gameId: BN): PublicKey {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("game"), creator.toBuffer(), gameId.toArrayLike(Buffer, "le", 8)],
    PROGRAM_ID,
  )[0];
}

export interface DelegationStatus {
  isDelegated: boolean;
  fqdn?: string;
}

export async function getDelegationStatus(account: PublicKey): Promise<DelegationStatus> {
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
  const body = (await response.json()) as {
    result?: DelegationStatus;
    error?: { message: string };
  };
  if (body.error) throw new Error(body.error.message);
  return body.result ?? { isDelegated: false };
}

/** Decoded on-chain game state, as anchor's coder emits it. */
export interface GameState {
  gameId: BN;
  creator: PublicKey;
  status: Record<string, object>;
  seats: SeatState[];
  seatCount: number;
  board: { owner: number; level: number }[];
  turn: number;
  phase: Record<string, object>;
  round: number;
  turnDeadline: BN;
  doublesCount: number;
  lastRoll: [number, number];
  winner: number;
  rngSeed: BN;
  bump: number;
}

export interface SeatState {
  kind: Record<string, object>;
  player: PublicKey;
  balance: BN;
  position: number;
  inJail: boolean;
  jailTurns: number;
  bankrupt: boolean;
}

export const enumName = (value: Record<string, object>): string => Object.keys(value)[0];

export const UNOWNED = 255;

/** Byte offset of `status` in the account: 8 discriminator + 8 game_id + 32 creator. */
const STATUS_OFFSET = 48;

/** Delegated accounts change base-layer owner to MagicBlock's delegation
 *  program, so discovering live games means searching there too. */
const DELEGATION_PROGRAM_ID = new PublicKey("DELeGGvXpWV2fqJUhqcF5ZSYMS4JTLjteaAMARRSaeSh");

import bs58 from "bs58";

const GAME_DISCRIMINATOR = bs58.encode(
  Uint8Array.from(
    (idl as { accounts: { name: string; discriminator: number[] }[] }).accounts.find(
      (a) => a.name === "Game",
    )!.discriminator,
  ),
);

/** Serialized size of a `Game` account. Required as a filter: other programs'
 *  accounts — notably the delegation program's own records — can collide on
 *  both the discriminator and the status byte, and decoding those overruns. */
const GAME_ACCOUNT_SIZE = 335;

async function fetchGamesByStatus(
  program: Program,
  owner: PublicKey,
  statusByteBase58: string,
): Promise<{ pda: PublicKey; state: GameState }[]> {
  const accounts = await baseConnection.getProgramAccounts(owner, {
    filters: [
      { dataSize: GAME_ACCOUNT_SIZE },
      { memcmp: { offset: 0, bytes: GAME_DISCRIMINATOR } },
      { memcmp: { offset: STATUS_OFFSET, bytes: statusByteBase58 } },
    ],
  });
  // Decode per account: one malformed record must not discard the whole list.
  return accounts.flatMap(({ pubkey, account }) => {
    try {
      return [
        {
          pda: pubkey,
          state: program.coder.accounts.decode("game", account.data) as GameState,
        },
      ];
    } catch (err) {
      console.warn(`Skipping undecodable game account ${pubkey.toBase58()}`, err);
      return [];
    }
  });
}

/** Games waiting for players (status byte 0 → base58 "1"). */
export const fetchOpenLobbies = (program: Program) =>
  fetchGamesByStatus(program, PROGRAM_ID, "1");

/** Live matches, watchable by anyone (status byte 1 → base58 "2"). Checks
 *  both owners: un-delegated actives under our program, delegated ones
 *  under the delegation program. */
export async function fetchActiveGames(
  program: Program,
): Promise<{ pda: PublicKey; state: GameState }[]> {
  const [own, delegated] = await Promise.all([
    fetchGamesByStatus(program, PROGRAM_ID, "2").catch(() => []),
    fetchGamesByStatus(program, DELEGATION_PROGRAM_ID, "2").catch(() => []),
  ]);
  return [...own, ...delegated];
}
