/**
 * Machine presence — the co-pilot says where it is (MISSION_DOD.md §4).
 * Field: "the user doesn't know where the GLM is working — no teamwork" and
 * "the platform looks dead while the climb works." One muted line from the
 * read-only clock (`GET /v1/climb/health` — CONSTANT_CLIMB.md): cadence
 * state, the last sweep's work, and the next window.
 *
 * Fences: existing payload fields only; fail-soft (a fetch error paints
 * nothing — the panel owns connect messaging); read-only; a flag off is
 * said; never a busy-spinner pretending work that did not happen.
 */
import { tr } from "./i18n.js";
import { gatewayJson } from "./gateway/client.js";
import { ensureHarnessTypography } from "./harness_typography.js";

/** Distinct words. Only live is product evidence. Anything else paints nothing. */
export function proofTierWord(tier) {
  const key = String(tier || "").trim().toLowerCase();
  if (key === "live") return tr("live evidence");
  if (key === "lab") return tr("lab result");
  if (key === "mock") return tr("mock result");
  return "";
}

function withProofTier(line, tier) {
  const word = proofTierWord(tier);
  if (!word) return line;
  return line ? `${line} · ${word}` : word;
}

/**
 * The one line from a climb-health payload. Empty string = paint nothing
 * (unknown state is never narrated).
 * @param {object|null} health `GET /v1/climb/health` body
 * @returns {string}
 */
export function machinePresenceLine(health) {
  if (!health || typeof health !== "object") return "";
  const tier = health.tier;
  const cadence = Number(health.cadence_minutes || 0);
  const last =
    health.last_sweep && typeof health.last_sweep === "object"
      ? health.last_sweep
      : null;
  // "A flag off is said" needs the API to actually SAY it — a thin payload
  // with no cadence field at all is unknown, and unknown paints nothing.
  if (health.cadence_minutes == null && !last) return withProofTier("", tier);
  if (cadence <= 0 && !last) {
    return withProofTier(tr("Co-pilot cadence is off — the climb runs on ingest and on demand."), tier);
  }
  if (!last) {
    return withProofTier(
      tr("Co-pilot clock is on (every {m} min) — no sweep recorded yet.").replace(
        "{m}",
        String(cadence),
      ),
      tier,
    );
  }
  const at = String(last.at || "").replace("T", " ").slice(0, 16);
  // A claim-first marker ({claimed:true}, no summary yet) is a sweep in
  // flight — never narrate it as "0 bids walked" (that invents a result).
  if (last.bids == null && last.seeded == null) {
    return withProofTier(
      tr("Co-pilot sweep started {at} — results land when it finishes.").replace(
        "{at}",
        at || tr("recently"),
      ),
      tier,
    );
  }
  const bits = [
    tr("Co-pilot swept {at} — {bids} bid(s) walked")
      .replace("{at}", at || tr("recently"))
      .replace("{bids}", String(last.bids ?? 0)),
    tr("{n} proposal(s) seeded").replace("{n}", String(last.seeded ?? 0)),
    // The fence rides the line (field feedback: seeded ≠ decided).
    tr("readings & proposals only — you decide at gates"),
  ];
  const computes = Number(last.computes_requested || 0);
  if (computes > 0) {
    bits.push(tr("{n} compute ask(s)").replace("{n}", String(computes)));
  }
  if (cadence > 0) {
    bits.push(tr("next within {m} min").replace("{m}", String(cadence)));
  }
  return withProofTier(bits.join(" · "), tier);
}

/**
 * Mount the presence line into a host element. Returns { refresh, el } —
 * call refresh after the command payload lands or the project changes.
 * Fail-soft like the climb strip: an unconfigured gateway or a non-OK
 * response leaves the line as it was.
 *
 * @param {{ host: HTMLElement, getProject?: () => string, fetchImpl?: typeof fetch, readJson?: (path: string) => Promise<object> }} opts
 */
export function attachMachinePresence({ host, getProject, fetchImpl, readJson } = {}) {
  ensureHarnessTypography(host?.ownerDocument || document);
  const line = document.createElement("div");
  line.className = "machine-presence";
  line.dataset.machinePresence = "1";
  if (host) host.appendChild(line);

  let seq = 0;
  async function refresh() {
    const mySeq = ++seq;
    try {
      const project = String(getProject ? getProject() : "").trim();
      const path =
        "/v1/climb/health" +
        (project ? `?project=${encodeURIComponent(project)}` : "");
      const body = await readClimbJson(path, { fetchImpl, readJson });
      if (mySeq !== seq || body == null) return;
      line.textContent = machinePresenceLine(body);
    } catch {
      /* fail-soft — presence never blocks or alarms the panel */
    }
  }
  /** Blank the line and cancel any in-flight paint — for project misses,
   *  401/404, and panel close: a stale sweep narration is fake teamwork. */
  function clear() {
    seq += 1;
    line.textContent = "";
  }
  return { refresh, clear, el: line };
}

/**
 * One climb read. Production goes through gatewayJson. A test may pass
 * readJson(path) or the older fetchImpl response shape. A late caller
 * drops the body with its own seq.
 * @param {string} path
 * @param {{ fetchImpl?: (url: string, init?: RequestInit) => Promise<{ok?: boolean, json?: () => Promise<object>}|object>, readJson?: (path: string) => Promise<object> }} [opts]
 */
export async function readClimbJson(path, { fetchImpl, readJson } = {}) {
  if (typeof readJson === "function") return readJson(path);
  if (typeof fetchImpl === "function") {
    const response = await fetchImpl(path);
    if (response && response.ok === false) return null;
    if (response && typeof response.json === "function") return response.json();
    return response;
  }
  return gatewayJson(path);
}

export default { machinePresenceLine, attachMachinePresence };
