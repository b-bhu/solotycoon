/**
 * Wallet abstraction: the game only needs a pubkey and transaction signing.
 * The Privy embedded wallet implements this in src/auth/AuthProvider.tsx.
 */
import { PublicKey, Transaction, VersionedTransaction } from "@solana/web3.js";

export interface GameWallet {
  publicKey: PublicKey;
  signTransaction<T extends Transaction | VersionedTransaction>(tx: T): Promise<T>;
  signAllTransactions<T extends Transaction | VersionedTransaction>(txs: T[]): Promise<T[]>;
}
