type CacheEntry<T> = {
  value: T;
  expiresAt: number;
  createdAt: number;
};

type CacheStats = {
  hits: number;
  misses: number;
  sets: number;
  entries: number;
  piiRedactionsTotal: number;
  lastCronSyncAt: string | null;
  portalChecksTotal: number;
  ragQueriesTotal: number;
};

const MAX_ENTRIES = 250;

const globalStore = globalThis as typeof globalThis & {
  __jonogonTtlCache?: Map<string, CacheEntry<unknown>>;
  __jonogonTelemetryStats?: CacheStats;
};

const cacheMap = globalStore.__jonogonTtlCache ?? new Map<string, CacheEntry<unknown>>();
globalStore.__jonogonTtlCache = cacheMap;

const stats: CacheStats = globalStore.__jonogonTelemetryStats ?? {
  hits: 0,
  misses: 0,
  sets: 0,
  entries: 0,
  piiRedactionsTotal: 0,
  lastCronSyncAt: null,
  portalChecksTotal: 0,
  ragQueriesTotal: 0,
};
globalStore.__jonogonTelemetryStats = stats;

export function getCached<T>(key: string): T | null {
  const entry = cacheMap.get(key);
  if (!entry) {
    stats.misses += 1;
    return null;
  }
  if (Date.now() > entry.expiresAt) {
    cacheMap.delete(key);
    stats.entries = cacheMap.size;
    stats.misses += 1;
    return null;
  }
  // Refresh LRU order
  cacheMap.delete(key);
  cacheMap.set(key, entry);
  stats.hits += 1;
  return entry.value as T;
}

export function setCached<T>(key: string, value: T, ttlMs: number): T {
  if (cacheMap.size >= MAX_ENTRIES) {
    const oldestKey = cacheMap.keys().next().value;
    if (oldestKey) cacheMap.delete(oldestKey);
  }
  cacheMap.set(key, {
    value,
    createdAt: Date.now(),
    expiresAt: Date.now() + ttlMs,
  });
  stats.sets += 1;
  stats.entries = cacheMap.size;
  return value;
}

export function recordPiiRedactions(count: number) {
  if (count > 0) stats.piiRedactionsTotal += count;
}

export function recordPortalCheck() {
  stats.portalChecksTotal += 1;
}

export function recordRagQuery() {
  stats.ragQueriesTotal += 1;
}

export function markCronSync() {
  stats.lastCronSyncAt = new Date().toISOString();
}

export function getObservabilitySnapshot() {
  const now = Date.now();
  for (const [key, entry] of cacheMap) {
    if (now > entry.expiresAt) cacheMap.delete(key);
  }
  stats.entries = cacheMap.size;
  const totalLookups = stats.hits + stats.misses;
  const hitRate = totalLookups > 0 ? Math.round((stats.hits / totalLookups) * 100) : 0;
  return {
    ...stats,
    hitRatePercent: hitRate,
    cacheBackend: process.env.UPSTASH_REDIS_REST_URL ? "Upstash Redis + In-Memory L1" : "In-Memory LRU TTL Store",
  };
}
