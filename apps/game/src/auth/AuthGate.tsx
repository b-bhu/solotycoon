/**
 * Authentication layer. With a Privy App ID configured: Google/email login
 * and an embedded Solana wallet, adapted to the GameWallet interface the
 * rest of the app uses. Without one — or via "continue as guest" — a local
 * burner wallet. The game code below this layer never knows the difference.
 */
import { PrivyProvider, usePrivy, useLogin } from "@privy-io/react-auth";
import {
  useSignTransaction,
  useWallets,
  type ConnectedStandardSolanaWallet,
} from "@privy-io/react-auth/solana";
import { PublicKey, Transaction, VersionedTransaction } from "@solana/web3.js";
import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";

import { BurnerWallet, GameWallet } from "../lib/wallet";

const APP_ID = process.env.EXPO_PUBLIC_PRIVY_APP_ID;

export interface AuthSession {
  wallet: GameWallet;
  label: string;
  logout?: () => void;
}

const AuthContext = createContext<AuthSession | null>(null);

export function useAuthSession(): AuthSession {
  const session = useContext(AuthContext);
  if (!session) throw new Error("useAuthSession outside AuthGate");
  return session;
}

/** Privy's signer works on serialized bytes; adapt it to web3.js objects. */
class PrivySolanaWallet implements GameWallet {
  constructor(
    private readonly wallet: ConnectedStandardSolanaWallet,
    private readonly signBytes: (args: {
      transaction: Uint8Array;
      wallet: ConnectedStandardSolanaWallet;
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
    const { signedTransaction } = await this.signBytes({ transaction: bytes, wallet: this.wallet });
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

function PrivyGateInner({
  children,
  initialGuest,
}: {
  children: ReactNode;
  initialGuest?: boolean;
}) {
  const { ready, authenticated, user, logout } = usePrivy();
  const { login } = useLogin();
  const { wallets } = useWallets();
  const { signTransaction } = useSignTransaction();
  const [guest, setGuest] = useState(initialGuest ?? false);

  const session = useMemo<AuthSession | null>(() => {
    if (guest) {
      return { wallet: BurnerWallet.load(), label: "guest (burner)" };
    }
    if (!authenticated || wallets.length === 0) return null;
    const label =
      user?.google?.email ?? user?.email?.address ?? "logged in";
    return {
      wallet: new PrivySolanaWallet(wallets[0], signTransaction),
      label,
      logout: () => logout(),
    };
  }, [guest, authenticated, wallets, user, signTransaction, logout]);

  if (session) {
    return <AuthContext.Provider value={session}>{children}</AuthContext.Provider>;
  }

  return (
    <View style={styles.root}>
      <Text style={styles.title}>SOLOTYCOON</Text>
      <Text style={styles.subtitle}>on-chain monopoly · powered by magicblock</Text>
      {!ready ? (
        <ActivityIndicator color="#3d5afe" />
      ) : authenticated ? (
        <>
          <ActivityIndicator color="#3d5afe" />
          <Text style={styles.hint}>Creating your Solana wallet…</Text>
        </>
      ) : (
        <>
          <Pressable style={[styles.button, styles.primary]} onPress={() => login()}>
            <Text style={styles.buttonText}>Log in — Google / Email</Text>
          </Pressable>
          <Pressable style={styles.button} onPress={() => setGuest(true)}>
            <Text style={styles.buttonText}>Continue as guest</Text>
          </Pressable>
        </>
      )}
    </View>
  );
}

export function AuthGate({
  children,
  initialGuest,
}: {
  children: ReactNode;
  /** Skip straight to the guest burner wallet — used by "Watch a table". */
  initialGuest?: boolean;
}) {
  if (!APP_ID) {
    // No Privy configured: straight to a burner wallet.
    const session: AuthSession = { wallet: BurnerWallet.load(), label: "burner" };
    return <AuthContext.Provider value={session}>{children}</AuthContext.Provider>;
  }
  return (
    <PrivyProvider
      appId={APP_ID}
      config={{
        embeddedWallets: {
          solana: { createOnLogin: "all-users" },
          ethereum: { createOnLogin: "off" },
        },
      }}
    >
      <PrivyGateInner initialGuest={initialGuest}>{children}</PrivyGateInner>
    </PrivyProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#0b0e1a",
    alignItems: "center",
    justifyContent: "center",
    gap: 14,
    padding: 24,
  },
  title: { color: "#fff", fontSize: 40, fontWeight: "900", letterSpacing: 5 },
  subtitle: { color: "#8a93b5", marginBottom: 24 },
  button: {
    backgroundColor: "#26304f",
    borderRadius: 10,
    paddingVertical: 14,
    paddingHorizontal: 28,
    minWidth: 280,
    alignItems: "center",
  },
  primary: { backgroundColor: "#3d5afe" },
  buttonText: { color: "#fff", fontWeight: "700", fontSize: 16 },
  hint: { color: "#8a93b5", fontSize: 13 },
});
