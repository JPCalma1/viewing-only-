/**
 * Signed download / Open preview — client TTL cache + optional sign-batch
 * prefetch. Cuts gateway + Spaces HEAD latency on repeat Open preview clicks
 * (Bring-in receipts / Files). Does not invent URLs for missing keys.
 */

/**
 * @param {string} key
 * @returns {string}
 */
export function normalizeSpacesKey(key) {
  return String(key || "")
    .trim()
    .replace(/^\/+/, "");
}

/**
 * @param {{ skewMs?: number, now?: () => number }} [opts]
 * @returns {{
 *   get: (key: string) => string,
 *   put: (key: string, url: string, expiresAtUtc?: string) => void,
 *   clear: () => void,
 *   size: () => number,
 * }}
 */
export function createSignedUrlCache(opts = {}) {
  const skewMs = Number(opts.skewMs) > 0 ? Number(opts.skewMs) : 30_000;
  const now = typeof opts.now === "function" ? opts.now : () => Date.now();
  /** @type {Map<string, { url: string, expiresAtMs: number }>} */
  const map = new Map();
  return {
    get(key) {
      const k = normalizeSpacesKey(key);
      if (!k) return "";
      const hit = map.get(k);
      if (!hit) return "";
      if (now() >= hit.expiresAtMs - skewMs) {
        map.delete(k);
        return "";
      }
      return hit.url;
    },
    put(key, url, expiresAtUtc) {
      const k = normalizeSpacesKey(key);
      const u = String(url || "").trim();
      if (!k || !u) return;
      let expiresAtMs = now() + 600_000;
      const parsed = Date.parse(String(expiresAtUtc || ""));
      if (Number.isFinite(parsed)) expiresAtMs = parsed;
      map.set(k, { url: u, expiresAtMs });
    },
    clear() {
      map.clear();
    },
    size() {
      return map.size;
    },
  };
}

/**
 * @param {{
 *   resolveAuth: () => Promise<{ configured?: boolean, gatewayUrl?: string, authorization?: string }>,
 *   fetchImpl?: typeof fetch,
 *   ttlSeconds?: number,
 *   cache?: ReturnType<typeof createSignedUrlCache>,
 *   batchLimit?: number,
 * }} opts
 * @returns {((spacesKey: string) => Promise<string>) & {
 *   sign: (spacesKey: string, ttlSeconds?: number) => Promise<string>,
 *   prefetch: (keys: Iterable<string>, ttlSeconds?: number) => Promise<{ ok: boolean, fetched: number }>,
 *   cache: ReturnType<typeof createSignedUrlCache>,
 * }}
 */
export function createSignedDownloadSigner(opts) {
  const resolveAuth = opts.resolveAuth;
  const fetchImpl = opts.fetchImpl || fetch;
  const ttlSeconds = Number(opts.ttlSeconds) > 0 ? Number(opts.ttlSeconds) : 600;
  const cache = opts.cache || createSignedUrlCache();
  const batchLimit = Math.max(1, Math.min(Number(opts.batchLimit) || 20, 100));

  /**
   * @param {string} path
   * @param {Record<string, unknown>} body
   */
  async function postJson(path, body) {
    const auth = await resolveAuth();
    if (!auth?.configured) throw new Error("Gateway not configured.");
    const base = String(auth.gatewayUrl || "").replace(/\/+$/, "");
    const r = await fetchImpl(base + path, {
      method: "POST",
      mode: "cors",
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        Authorization: String(auth.authorization || ""),
      },
      body: JSON.stringify(body),
    });
    if (!r.ok) {
      const detail = await r.text().catch(() => "");
      throw new Error(
        `${path} HTTP ${r.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`,
      );
    }
    return r.json();
  }

  /**
   * @param {string} spacesKey
   * @param {number} [ttl]
   */
  async function sign(spacesKey, ttl = ttlSeconds) {
    const key = normalizeSpacesKey(spacesKey);
    if (!key) throw new Error("empty key");
    const hit = cache.get(key);
    if (hit) return hit;
    const body = await postJson("/v1/downloads/sign", {
      key,
      max_ttl_seconds: ttl,
    });
    const url = String(body?.url || body?.signed_url || "").trim();
    if (!url) throw new Error("empty signed url");
    cache.put(key, url, body?.expires_at_utc);
    return url;
  }

  /**
   * Idle prefetch via sign-batch. Fail-soft — never blocks the UI.
   * @param {Iterable<string>} keys
   * @param {number} [ttl]
   */
  async function prefetch(keys, ttl = ttlSeconds) {
    const need = [];
    const seen = new Set();
    for (const raw of keys || []) {
      const k = normalizeSpacesKey(raw);
      if (!k || seen.has(k) || cache.get(k)) continue;
      seen.add(k);
      need.push(k);
      if (need.length >= batchLimit) break;
    }
    if (!need.length) return { ok: true, fetched: 0 };
    try {
      const body = await postJson("/v1/downloads/sign-batch", {
        keys: need,
        max_ttl_seconds: ttl,
      });
      const downloads = Array.isArray(body?.downloads) ? body.downloads : [];
      for (const d of downloads) {
        cache.put(d?.key, d?.url, d?.expires_at_utc);
      }
      return { ok: true, fetched: downloads.length };
    } catch {
      return { ok: false, fetched: 0 };
    }
  }

  /** @type {any} */
  const signer = (spacesKey) => sign(spacesKey);
  signer.sign = sign;
  signer.prefetch = prefetch;
  signer.cache = cache;
  return signer;
}

/**
 * Schedule best-effort prefetch (idle when available).
 * @param {{ prefetch?: (keys: Iterable<string>) => Promise<unknown> }|null|undefined} signer
 * @param {Iterable<string>} keys
 * @param {{ schedule?: (fn: () => void) => void }} [opts]
 */
export function scheduleSignedPrefetch(signer, keys, opts = {}) {
  if (typeof signer?.prefetch !== "function") return;
  const list = [...(keys || [])].map(normalizeSpacesKey).filter(Boolean);
  if (!list.length) return;
  const run = () => {
    try {
      void signer.prefetch(list);
    } catch {
      /* fail-soft */
    }
  };
  if (typeof opts.schedule === "function") {
    opts.schedule(run);
    return;
  }
  const ric = typeof globalThis !== "undefined" ? globalThis.requestIdleCallback : null;
  if (typeof ric === "function") {
    ric(() => run(), { timeout: 1500 });
    return;
  }
  setTimeout(run, 0);
}
