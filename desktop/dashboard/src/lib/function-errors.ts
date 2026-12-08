/**
 * Whether a failed call found no function to answer it.
 *
 * An instance deployed from a bundle that did not carry a function yet
 * answers with a 404 of its own, InsForge's gateway's: "Function not found or
 * not active". That is to be told from a 404 a function gives on purpose — a
 * profile page's for an account that is not on the board — so it is read by
 * the server's words, which fetchInsforgeFunction keeps as `reason`.
 */
export function isFunctionMissingError(err: unknown): boolean {
  const failed = err as { status?: unknown; reason?: unknown } | null;
  return failed?.status === 404 && typeof failed.reason === "string" && /function not found/i.test(failed.reason);
}
