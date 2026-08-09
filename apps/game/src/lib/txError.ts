/**
 * Turning a failed transaction into something a human can act on.
 *
 * web3.js's `SendTransactionError` builds its `.message` in a constructor that
 * switches on an `action` field. When a caller constructs one without that
 * field — which several wrappers in the wallet/Anchor stack do — the switch
 * falls through and the message becomes the literal string
 * `Unknown action 'undefined'`, discarding the transaction message and the
 * program logs entirely.
 *
 * The real failure is still on the object, just not where `.message` looks.
 * This reads the useful fields directly, so a rejected instruction says what
 * the program actually complained about.
 */
import { SendTransactionError } from "@solana/web3.js";

/** Anchor puts the human-readable reason in a log line like
 *  `Program log: AnchorError ... Error Message: Not your turn.` */
function reasonFromLogs(logs: string[]): string | null {
  const anchorMessage = logs.find((l) => l.includes("Error Message:"));
  if (anchorMessage) {
    return anchorMessage.split("Error Message:")[1]?.trim().replace(/\.$/, "") ?? null;
  }
  // Non-Anchor failures (a raw require!, a CPI, a constraint) still log a
  // "Program ... failed: <reason>" line worth surfacing.
  const failed = logs.find((l) => l.includes("failed:"));
  if (failed) return failed.split("failed:")[1]?.trim() ?? null;
  return null;
}

/**
 * Best available description of why a transaction failed.
 *
 * Callers should prefer this over `error.message` for anything that touches
 * the chain — `.message` is unreliable for exactly the reason above.
 */
export function describeTxError(e: unknown): string {
  if (e instanceof SendTransactionError) {
    // `transactionError` exposes the message and logs the constructor stashed
    // away before it mangled `.message`.
    const { message, logs } = e.transactionError;
    const reason = logs?.length ? reasonFromLogs(logs) : null;
    if (reason) return reason;
    if (message) return message;
  }

  // Anchor wraps some failures in its own error type that keeps the logs.
  const anchorLogs = (e as { logs?: unknown })?.logs;
  if (Array.isArray(anchorLogs)) {
    const reason = reasonFromLogs(anchorLogs as string[]);
    if (reason) return reason;
  }

  if (e instanceof Error) {
    // A mangled message is worse than useless — it sends you hunting for a
    // bug in your own code that doesn't exist. Say what it really means.
    if (e.message.startsWith("Unknown action")) {
      return "Transaction failed — the program rejected it. Check the console for logs.";
    }
    return e.message;
  }
  return String(e);
}

/** Full detail for the console: message plus every program log. */
export function logTxError(label: string, e: unknown): void {
  const logs =
    e instanceof SendTransactionError
      ? e.transactionError.logs
      : Array.isArray((e as { logs?: unknown })?.logs)
        ? ((e as { logs: string[] }).logs)
        : undefined;
  console.error(`[${label}] ${describeTxError(e)}`, { error: e, logs });
}
