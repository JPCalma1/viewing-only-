/**
 * Probe gateway GET /v1/ingest/capabilities for DWG convert live flag and
 * Process droplet honesty (LLM key presence · reads PDF). Session-cached;
 * fail-open to { dwgConvertLive: false, llmKeyPresent: null }.
 */

import { getGatewayConfig, resolveGatewayAuth } from "./gateway_settings.js";
import { fetchWithDeadline } from "./fetch_deadline.js";

/** @typedef {{ dwgConvertLive: boolean, backend: string|null, runnerGitSha: string|null, llmKeyPresent: boolean|null, readsPdf: boolean|null, processLine: string, fetchedAt?: number }} IngestCaps */

/** @type {IngestCaps | null} */
let _cache = null;
const TTL_MS = 60_000;

function _empty() {
  return {
    dwgConvertLive: false,
    backend: null,
    runnerGitSha: null,
    llmKeyPresent: null,
    readsPdf: null,
    processLine: "",
    occ: null,
    ifcopenshell: null,
    ezdxf: null,
  };
}

function _fromPayload(data) {
  const dwg = data?.dwg_convert || {};
  const process = data?.process || {};
  const unknown = Boolean(process.unknown) || process.llm_key_present == null;
  return {
    dwgConvertLive: Boolean(dwg.live),
    backend: dwg.backend != null ? String(dwg.backend) : null,
    runnerGitSha: String(data?.runner?.git_sha || "").trim() || null,
    llmKeyPresent: unknown ? null : Boolean(process.llm_key_present),
    readsPdf: unknown || process.reads_pdf == null ? null : Boolean(process.reads_pdf),
    processLine: String(process.line || ""),
    occ: _flag(data?.extract?.occ),
    ifcopenshell: _flag(data?.extract?.ifcopenshell),
    ezdxf: _flag(data?.extract?.ezdxf),
  };
}

function _flag(v) {
  if (v === true) return true;
  if (v === false) return false;
  return null;
}

/**
 * @param {{ force?: boolean }} [opts]
 * @returns {Promise<{ dwgConvertLive: boolean, backend: string|null, runnerGitSha: string|null, llmKeyPresent: boolean|null, readsPdf: boolean|null, processLine: string }>}
 */
export async function fetchIngestCapabilities(opts = {}) {
  const now = Date.now();
  if (!opts.force && _cache && now - _cache.fetchedAt < TTL_MS) {
    return {
      dwgConvertLive: _cache.dwgConvertLive,
      backend: _cache.backend,
      runnerGitSha: _cache.runnerGitSha,
      llmKeyPresent: _cache.llmKeyPresent,
      readsPdf: _cache.readsPdf,
      processLine: _cache.processLine,
      occ: _cache.occ,
      ifcopenshell: _cache.ifcopenshell,
      ezdxf: _cache.ezdxf,
    };
  }
  const fallback = _empty();
  try {
    const cfg = getGatewayConfig();
    if (!cfg?.configured || !cfg.gatewayUrl) {
      _cache = { ...fallback, fetchedAt: now };
      return fallback;
    }
    const auth = await resolveGatewayAuth();
    const base = String(cfg.gatewayUrl).replace(/\/$/, "");
    const headers = {};
    if (auth?.authorization) headers.Authorization = auth.authorization;
    const resp = await fetchWithDeadline(`${base}/v1/ingest/capabilities`, { headers });
    if (!resp.ok) {
      _cache = { ...fallback, fetchedAt: now };
      return fallback;
    }
    const parsed = _fromPayload(await resp.json());
    _cache = { ...parsed, fetchedAt: now };
    return parsed;
  } catch {
    _cache = { ...fallback, fetchedAt: now };
    return fallback;
  }
}

/** Test helper — reset session cache. */
export function resetIngestCapabilitiesCache() {
  _cache = null;
}
