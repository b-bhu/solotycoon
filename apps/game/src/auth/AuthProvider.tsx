/**
 * Authentication. Privy social login with an embedded Solana wallet.
 *
 * There is no auth screen: the app renders logged-out and the wallet is
 * simply absent until the visitor connects. Everything readable on chain
 * (open tables, live games, a match in progress) works without it; only
 * actions that must be signed call `connect()`.
 */
import { PrivyProvider, usePrivy, useLogin } from "@privy-io/react-auth";
import {
  toSolanaWalletConnectors,
  useCreateWallet,
  useSignTransaction,
  useWallets,
  type ConnectedStandardSolanaWallet,
} from "@privy-io/react-auth/solana";
import { PublicKey, Transaction, VersionedTransaction } from "@solana/web3.js";
import { createContext, useContext, useEffect, useMemo, useRef, type ReactNode } from "react";

import { createSolanaRpc, createSolanaRpcSubscriptions } from "@solana/kit";

import { BASE_RPC } from "../lib/solana";
import { GameWallet } from "../lib/wallet";

const APP_ID = process.env.EXPO_PUBLIC_PRIVY_APP_ID;

/** The one chain this game runs on. Privy's signing hooks default to
 *  solana:mainnet when a chain isn't passed, so it must travel with every
 *  signature request. (Privy's SolanaChain type isn't publicly exported,
 *  hence the literal.) */
const GAME_CHAIN = "solana:devnet" as const;
type GameChain = typeof GAME_CHAIN;

/** Privy resolves wallet sign-in against these; devnet is the only chain
 *  this game runs on. Built once — creating RPC clients per render would
 *  reconnect the websocket on every update. */
const SOLANA_RPCS = {
  [GAME_CHAIN]: {
    rpc: createSolanaRpc(BASE_RPC),
    rpcSubscriptions: createSolanaRpcSubscriptions(BASE_RPC.replace(/^http/, "ws")),
    blockExplorerUrl: "https://explorer.solana.com?cluster=devnet",
  },
} as const;

export interface AuthSession {
  /** The connected wallet, or null when logged out. */
  wallet: GameWallet | null;
  /** Human label for the session (email/handle), or null when logged out. */
  label: string | null;
  /** True once Privy has finished restoring any previous session. */
  ready: boolean;
  /** Opens the Privy login modal. No-op if already connected. */
  connect: () => void;
  logout: () => void;
}

const AuthContext = createContext<AuthSession | null>(null);

export function useAuth(): AuthSession {
  const session = useContext(AuthContext);
  if (!session) throw new Error("useAuth outside AuthProvider");
  return session;
}

/** Privy's signer works on serialized bytes; adapt it to web3.js objects. */
class PrivySolanaWallet implements GameWallet {
  constructor(
    private readonly wallet: ConnectedStandardSolanaWallet,
    private readonly signBytes: (args: {
      transaction: Uint8Array;
      wallet: ConnectedStandardSolanaWallet;
      chain?: GameChain;
    }) => Promise<{ signedTransaction: Uint8Array }>,
  ) {}

  get publicKey(): PublicKey {
    return new PublicKey(this.wallet.address);
  }

  async signTransaction<T extends Transaction | VersionedTransaction>(tx: T): Promise<T> {
    const bytes =
      tx instanceof VersionedTransaction
        ? tx.serialize()
        : new Uint8Array(tx.serialize({ requireAllSignatures: false, verifySignatures: false }));
    // Without an explicit chain, Privy's signer defaults to solana:mainnet
    // and throws "No RPC configuration found" — this game is devnet-only.
    const { signedTransaction } = await this.signBytes({
      transaction: bytes,
      wallet: this.wallet,
      chain: GAME_CHAIN,
    });
    return (
      tx instanceof VersionedTransaction
        ? VersionedTransaction.deserialize(signedTransaction)
        : Transaction.from(signedTransaction)
    ) as T;
  }

  async signAllTransactions<T extends Transaction | VersionedTransaction>(txs: T[]): Promise<T[]> {
    const signed: T[] = [];
    for (const tx of txs) signed.push(await this.signTransaction(tx));
    return signed;
  }
}

function PrivySession({ children }: { children: ReactNode }) {
  const { ready, authenticated, user, logout } = usePrivy();
  const { login } = useLogin();
  const { ready: walletsReady, wallets } = useWallets();
  const { createWallet } = useCreateWallet();
  const { signTransaction } = useSignTransaction();
  const creatingWallet = useRef(false);

  // An email/Google user has no wallet of their own, so Privy mints an
  // embedded one. `createOnLogin` covers users who sign up after that
  // setting existed; anyone who authenticated before it — or whose
  // creation was interrupted — arrives with none. Create it on the spot,
  // otherwise the session stays wallet-less and every action is dead.
  useEffect(() => {
    if (!authenticated || !walletsReady || wallets.length > 0) return;
    if (creatingWallet.current) return;
    creatingWallet.current = true;
    createWallet()
      .catch(() => {
        // Already exists or the user dismissed the flow — either way the
        // wallets list is the source of truth, so just allow a retry.
      })
      .finally(() => {
        creatingWallet.current = false;
      });
  }, [authenticated, walletsReady, wallets.length, createWallet]);

  const session = useMemo<AuthSession>(() => {
    const connected = authenticated && wallets.length > 0;
    // Email logins show the address; wallet logins have none, so fall back
    // to a short form of the wallet itself.
    const address = connected ? wallets[0].address : "";
    const shortAddress = address ? `${address.slice(0, 4)}…${address.slice(-4)}` : "connected";
    return {
      wallet: connected ? new PrivySolanaWallet(wallets[0], signTransaction) : null,
      label: connected ? (user?.email?.address ?? shortAddress) : null,
      // "Ready" means we know the answer either way. While an authenticated
      // user's wallet is still loading (or being created), the UI must wait
      // rather than render as logged-out.
      ready: ready && (!authenticated || walletsReady),
      connect: () => {
        if (!connected) login();
      },
      logout: () => logout(),
    };
  }, [ready, walletsReady, authenticated, wallets, user, signTransaction, login, logout]);

  return <AuthContext.Provider value={session}>{children}</AuthContext.Provider>;
}

/** Rendered when no Privy app id is configured — the app still works for
 *  reading; every connect() is a no-op. */
function DisabledAuth({ children }: { children: ReactNode }) {
  const session = useMemo<AuthSession>(
    () => ({
      wallet: null,
      label: null,
      ready: true,
      connect: () => {
        console.warn("Privy app id missing: set EXPO_PUBLIC_PRIVY_APP_ID");
      },
      logout: () => {},
    }),
    [],
  );
  return <AuthContext.Provider value={session}>{children}</AuthContext.Provider>;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  if (!APP_ID) return <DisabledAuth>{children}</DisabledAuth>;
  return (
    <PrivyProvider
      appId={APP_ID}
      config={{
        // Declared explicitly rather than relying on the SDK default, so the
        // modal can't drift if Privy changes what "unset" means.
        loginMethods: ["email", "google", "wallet"],
        // Solana only: the game program lives on Solana, so an EVM wallet
        // could never sign a move. Without this the modal defaults to
        // showing Ethereum wallets.
        appearance: { walletChainType: "solana-only" },
        externalWallets: { solana: { connectors: toSolanaWalletConnectors() } },
        // Without an explicit RPC, wallet sign-in resolves to solana:mainnet
        // and fails ("No RPC configuration found"). The game is devnet-only.
        solana: { rpcs: SOLANA_RPCS },
        embeddedWallets: {
          solana: { createOnLogin: "all-users" },
          ethereum: { createOnLogin: "off" },
          // Belt and braces alongside session keys. Session keys remove the
          // prompt for gameplay; this removes Privy's own confirmation modal
          // for the few wallet-level actions that remain (create, start,
          // delegate), so an embedded-wallet player is never interrupted.
          // External wallets still prompt — that's their extension, not us.
          showWalletUIs: false,
        },
      }}
    >
      <PrivySession>{children}</PrivySession>
    </PrivyProvider>
  );
}
