/**
 * Fixed-window rate limiter.
 *
 * In-memory: effective per server instance. On Vercel each warm lambda has its
 * own window, so this blunts brute force but is not a global guarantee — swap
 * `store` for Upstash Redis / Vercel KV for a shared limit (see README).
 * Supabase Auth applies its own server-side limits to auth endpoints as well.
 */
interface Window {
  count: number;
  resetAt: number;
}

const store = new Map<string, Window>();

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export function rateLimit(key: string, limit: number, windowMs: number, now: number = Date.now()): RateLimitResult {
  const current = store.get(key);
  if (!current || current.resetAt <= now) {
    store.set(key, { count: 1, resetAt: now + windowMs });
    if (store.size > 10_000) prune(now);
    return { allowed: true, remaining: limit - 1, retryAfterSeconds: 0 };
  }
  current.count += 1;
  const allowed = current.count <= limit;
  return {
    allowed,
    remaining: Math.max(limit - current.count, 0),
    retryAfterSeconds: allowed ? 0 : Math.ceil((current.resetAt - now) / 1000),
  };
}

function prune(now: number) {
  for (const [k, w] of store) if (w.resetAt <= now) store.delete(k);
}

export function resetRateLimits() {
  store.clear();
}

export function clientIp(headers: Headers): string {
  return headers.get("x-forwarded-for")?.split(",")[0]?.trim() || headers.get("x-real-ip") || "unknown";
}
