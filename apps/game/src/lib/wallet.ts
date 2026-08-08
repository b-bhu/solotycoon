/**
 * Wallet abstraction: the game only needs a pubkey and transaction signing.
 * BurnerWallet (auto-generated, persisted locally) works with zero setup;
 * a Privy-backed wallet plugs into the same interface once configured.
 */
import { Keypair, PublicKey, Transaction, VersionedTransaction } from "@solana/web3.js";

export interface GameWallet {
  publicKey: PublicKey;
  signTransaction<T extends Transaction | VersionedTransaction>(tx: T): Promise<T>;
  signAllTransactions<T extends Transaction | VersionedTransaction>(txs: T[]): Promise<T[]>;
}

const STORAGE_KEY = "solotycoon-burner";

export class BurnerWallet implements GameWallet {
  readonly keypair: Keypair;

  constructor(keypair: Keypair) {
    this.keypair = keypair;
  }

  static load(): BurnerWallet {
    const stored = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (stored) {
      try {
        return new BurnerWallet(Keypair.fromSecretKey(new Uint8Array(JSON.parse(stored))));
      } catch {
        // fall through to a fresh keypair
      }
    }
    const keypair = Keypair.generate();
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(Array.from(keypair.secretKey)));
    return new BurnerWallet(keypair);
  }

  get publicKey(): PublicKey {
    return this.keypair.publicKey;
  }

  async signTransaction<T extends Transaction | VersionedTransaction>(tx: T): Promise<T> {
    if (tx instanceof VersionedTransaction) {
      tx.sign([this.keypair]);
    } else {
      tx.partialSign(this.keypair);
    }
    return tx;
  }

  async signAllTransactions<T extends Transaction | VersionedTransaction>(txs: T[]): Promise<T[]> {
    for (const tx of txs) {
      await this.signTransaction(tx);
    }
    return txs;
  }
}
