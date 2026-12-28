export const COOLDOWN_MS = 15 * 60 * 1000;

export const remainingMs = (lastDrawMs: number, serverNowMs: number) =>
  Math.max(0, lastDrawMs + COOLDOWN_MS - serverNowMs);

/** Nothing is announced until there is a mark to compare with. */
export const isNewNote = (newestMs: number, seenMs: number | null) => seenMs !== null && newestMs > seenMs;
