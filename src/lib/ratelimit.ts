/**
 * SnapShare — Rate Limiting & Resource Guards (A04:2021 — Insecure Design)
 *
 * Client-side guards against:
 *   - Signaling exhaustion (too many connection attempts)
 *   - Memory-based DoS (oversized allocations from malicious metadata)
 *   - Message flooding on the data channel
 */

// ──────────────────────────────────────────────
// Token-Bucket Rate Limiter
// ──────────────────────────────────────────────

export class RateLimiter {
  private tokens: number;
  private lastRefill: number;

  constructor(
    /** Maximum burst tokens */
    private readonly maxTokens: number,
    /** Tokens restored per second */
    private readonly refillRate: number
  ) {
    this.tokens = maxTokens;
    this.lastRefill = Date.now();
  }

  /**
   * Try to consume one token. Returns true if allowed.
   */
  tryConsume(): boolean {
    this.refill();
    if (this.tokens >= 1) {
      this.tokens -= 1;
      return true;
    }
    return false;
  }

  private refill(): void {
    const now = Date.now();
    const elapsed = (now - this.lastRefill) / 1000;
    this.tokens = Math.min(this.maxTokens, this.tokens + elapsed * this.refillRate);
    this.lastRefill = now;
  }
}

// ──────────────────────────────────────────────
// Pre-configured Limiters
// ──────────────────────────────────────────────

/**
 * Limits incoming connection attempts: max 5 burst, 1/sec refill.
 * Prevents signaling exhaustion attacks.
 */
export function createConnectionLimiter(): RateLimiter {
  return new RateLimiter(5, 1);
}

/**
 * Limits incoming data messages: max 200 burst, 100/sec refill.
 * Prevents message-flooding DoS.
 */
export function createMessageLimiter(): RateLimiter {
  return new RateLimiter(200, 100);
}

// ──────────────────────────────────────────────
// Resource Guards
// ──────────────────────────────────────────────

/** Maximum allowed chunk allocation array length */
const MAX_ARRAY_ALLOC = 32_768; // = MAX_CHUNK_COUNT from sanitize.ts

/**
 * Guard against over-allocation when the receiver creates
 * the chunk buffer array based on peer-provided totalChunks.
 */
export function isSafeAllocation(totalChunks: number): boolean {
  return (
    Number.isInteger(totalChunks) &&
    totalChunks > 0 &&
    totalChunks <= MAX_ARRAY_ALLOC
  );
}

// ──────────────────────────────────────────────
// Session Expiry (A07:2021 — short-lived sessions)
// ──────────────────────────────────────────────

/**
 * Default session TTL: 30 minutes.
 * After this, the peer connection should be destroyed.
 */
export const SESSION_TTL_MS = 30 * 60 * 1000;

/**
 * Creates a one-shot timer that fires `onExpiry` after TTL.
 * Returns a cancel function.
 */
export function createSessionTimer(
  onExpiry: () => void,
  ttlMs: number = SESSION_TTL_MS
): () => void {
  const id = setTimeout(onExpiry, ttlMs);
  return () => clearTimeout(id);
}

// ──────────────────────────────────────────────
// Connection-attempt tracker (de-dup by peer ID)
// ──────────────────────────────────────────────

/**
 * Tracks recently-seen peer IDs to detect replay/flood.
 * Entries auto-expire after `windowMs`.
 */
export class ConnectionTracker {
  private seen = new Map<string, number>();

  constructor(private readonly windowMs: number = 60_000) {}

  /**
   * Returns true if this peer ID has been seen within the window.
   */
  isDuplicate(peerId: string): boolean {
    this.prune();
    return this.seen.has(peerId);
  }

  record(peerId: string): void {
    this.seen.set(peerId, Date.now());
  }

  private prune(): void {
    const cutoff = Date.now() - this.windowMs;
    for (const [id, ts] of this.seen) {
      if (ts < cutoff) this.seen.delete(id);
    }
  }
}
