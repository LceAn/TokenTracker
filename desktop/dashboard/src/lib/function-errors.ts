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

/**
 * Whether a failed call was answered by an image.
 *
 * The two badge functions — a README badge and a profile card — answer an
 * SVG and nothing else, so a caller that reads JSON finds every answer of
 * theirs a failure. A successful one is the function's own word that it is
 * there, which fetchInsforgeFunction keeps as `status` and `contentType`.
 * A refusal of theirs is not read as that word: the image it would give is
 * not one to put in a README.
 */
export function isImageAnswerError(err: unknown): boolean {
  const failed = err as { status?: unknown; contentType?: unknown } | null;
  return typeof failed?.status === "number" && failed.status >= 200 && failed.status < 300
    && typeof failed.contentType === "string" && /^image\//i.test(failed.contentType.trim());
}
