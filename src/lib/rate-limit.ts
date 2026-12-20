const WINDOW_MS = 60_000;
const LIMIT = 20;
const MAX_KEYS = 5000;
const hits = new Map<string, { count: number; resetAt: number }>();

/** Fixed window, held in memory per server instance. Returns seconds to wait, or 0. */
export function rateLimit(key: string, now = Date.now()): number {
  const entry = hits.get(key);
  if (!entry || entry.resetAt <= now) {
    if (hits.size >= MAX_KEYS) for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
    if (hits.size >= MAX_KEYS) hits.clear();
    hits.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return 0;
  }
  entry.count++;
  return entry.count > LIMIT ? Math.ceil((entry.resetAt - now) / 1000) : 0;
}
