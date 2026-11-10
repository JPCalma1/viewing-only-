/**
 * RCD¹ Process-proposal apply on the RCD panel (field UAT D3b).
 *
 * Graph reads tagged RCD lists and Excel tables (Workbook / Lists API).
 * After Pull → Process, `rcd_baseline_proposals.csv` is the scrape (cues + GLM when a key is set). This
 * module puts Apply draft on the hollow/empty RCD table so operators do
 * not re-type CSV. Machine never approves. RCD² C·W·F stays authored.
 */

import { fetchArtifactText } from "./workspace/artifact_source.js";
import { parseDelimited } from "./lib/csv.js";
import { resolveGatewayAuth } from "./gateway_settings.js";
import { fetchWithDeadline } from "./fetch_deadline.js";
import { bidContext, setRcd } from "./state/stores.js";
import { laneArtifactUrl } from "./bid_review_panel.js";
import { resolveProjectBidFromPrefix } from "./project_slug.js";
import { pathwayButton } from "./pathway_button.js";
import { scrollIntoViewRespectingMotion } from "./scroll_into_view.js";
import { tr } from "./i18n.js";
import { appendRcdBidReviewPathway, rcdManualAuthorshipLine } from "./rcd_bid_review_path.js";
import { appendRcdEmptyHonesty, RCD_EMPTY_NO_PROPOSALS_LINE } from "./rcd_empty_honesty.js";
import { appendRcdDraftTable } from "./rcd_draft_table.js";
import { splitRcdApplyRows, paintRcdApplyOnmHeldLine } from "./rcd_vacuum_yield_face.js";
import { reconstructionRcdProposals } from "./pdf_reconstruction_open.js";

export const RCD_HOWTO_STEPS = Object.freeze([
  "Pull bid files from SharePoint (tagged RCD tables via Graph APIs — not a cell scrape).",
  "Process — cues plus GLM (publish-droplet key; gateway chat key does not reach Process; LUXON_BID_DOC_LLM=0 off) propose RCD¹ rows from PDF notes and table cells, not STP · CAD geometry.",
  "When the RCD¹ table is empty, Process loads those rows as draft. You still approve. Apply stays as retry.",
  "RCD² C·W·F stays authored after ONM seed. CSV attach below is the fallback.",
]);

/** In-flight / done keys so hollow re-renders do not POST apply twice. */
const _autoApplied = new Set();

/** Test hook — production never calls this. */
export function resetRcdAutoApplyForTests() {
  _autoApplied.clear();
}

export function rcdAutoApplyKey(project, rows) {
  const ids = (Array.isArray(rows) ? rows : [])
    .map((r) => String(r?.proposal_id || r?.parameter || ""))
    .filter(Boolean)
    .slice(0, 12)
    .join(",");
  return `${String(project || "").trim()}::${ids}`;
}

/** One-shot key per project + bid prefix — empty prefix must not burn mdcc. */
export function rcdPublishedApplyKey(project, prefix) {
  return `${String(project || "").trim()}::${String(prefix || "").trim() || "_"}::published`;
}

export function shouldAutoApplyRcdDraft({ hollow, hasOperator, proposalCount } = {}) {
  return Boolean(hollow && hasOperator && Number(proposalCount) > 0);
}

/** Scroll the operator ingest form into view (CSV fallback, not the primary scrape). */
export function openRcdIngestForm(panelEl) {
  try {
    const form = panelEl?.querySelector?.("details.rcd-ingest");
    if (form) {
      form.open = true;
      scrollIntoViewRespectingMotion(form, { block: "start" });
    }
  } catch {
    /* scroll is best-effort */
  }
}

/**
 * Collapsible how-to: Pull → Process → Apply draft. CSV attach is fallback.
 * @param {HTMLElement} parent
 * @param {(tag: string, opts?: object, kids?: any) => HTMLElement} el
 * @param {(s: string) => string} t
 */
export function appendRcdHowTo(parent, el, t) {
  if (!parent || typeof el !== "function") return;
  const trFn = typeof t === "function" ? t : (s) => s;
  const details = el("details", { cls: "rcd-howto" });
  const summary = document.createElement("summary");
  summary.textContent = trFn("How to ingest or update this baseline");
  details.appendChild(summary);
  const ol = el("ol", { cls: "rcd-howto-steps" });
  for (const step of RCD_HOWTO_STEPS) ol.appendChild(el("li", { text: trFn(step) }));
  details.appendChild(ol);
  const where = el("p", { cls: "rcd-howto-where" });
  where.appendChild(el("span", { text: trFn("Where it lives:") }));
  where.appendChild(document.createTextNode(" "));
  where.appendChild(el("code", { text: "projects/<project>/_rcd/" }));
  details.appendChild(where);
  details.appendChild(
    el("p", {
      cls: "rcd-howto-note",
      text: trFn(
        "Baseline is authored at publish. Admins may ingest or update here — the runtime never changes it alone.",
      ),
    }),
  );
  parent.appendChild(details);
}

/**
 * Resolve the Process-extract CSV. Prefer an explicit manifest key, else a
 * sibling of publish CSVs, else `_outputs/_rcd/rcd_manifest.json` → csv/.
 * @param {{ urls?: object, manifestUrl?: string }} [opts]
 * @returns {string}
 */
export function rcdProposalCsvUrl(opts = {}) {
  const urls = opts.urls && typeof opts.urls === "object" ? opts.urls : {};
  const direct = laneArtifactUrl(urls, "rcdBaselineProposalsCsv", "rcd_baseline_proposals.csv");
  if (direct) return direct;
  const man = String(opts.manifestUrl || "").trim();
  const cut = man.lastIndexOf("/_rcd/");
  if (cut > 0) return `${man.slice(0, cut)}/csv/rcd_baseline_proposals.csv`;
  return "";
}

function _bidUrls() {
  const ctx = bidContext.get?.() || {};
  return (
    ctx.urls ||
    ctx.outputArtifacts ||
    ctx.viewer?.outputArtifacts ||
    ctx.viewer ||
    {}
  );
}

async function _defaultGatewayFetch(path, init = {}) {
  const auth = await resolveGatewayAuth();
  if (!auth.configured) throw new Error(tr("Connect a gateway in Settings first."));
  const url = auth.gatewayUrl.replace(/\/+$/, "") + path;
  return fetchWithDeadline(url, {
    mode: "cors",
    cache: "no-store",
    ...init,
    headers: {
      Authorization: auth.authorization,
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...(init.headers || {}),
    },
  });
}

function _sourceFile(row) {
  const rel = String(row?.rel_path || row?.relPath || "")
    .trim()
    .replace(/\\/g, "/");
  const name = rel.split("/").filter(Boolean).pop() || "";
  return name || String(row?.source_ref || "").trim();
}

/** Same rule as auto_apply_worthy: a measure, or a table/GLM read. */
function _cueHasMeasure(row) {
  if (String(row?.value || "").trim()) return true;
  const engine = String(row?.engine || "").trim().toLowerCase();
  return engine === "table_grid" || engine === "llm";
}

function _proposalRows(rows) {
  return (Array.isArray(rows) ? rows : [])
    .map((r) => ({
      proposal_id: String(r.proposal_id || ""),
      rcd_group: String(r.rcd_group || ""),
      parameter: String(r.parameter || ""),
      value: String(r.value || ""),
      unit: String(r.unit || ""),
      statement: String(r.statement || ""),
      source_ref: _sourceFile(r),
      rel_path: String(r.rel_path || r.relPath || ""),
      confidence: String(r.confidence || ""),
      engine: String(r.engine || ""),
    }))
    .filter((r) => r.rcd_group && r.parameter);
}

/** Rows that fill the draft. Keyword hits stay on the table and are not posted. */
function _rowsThatFillDraft(rows) {
  const { apply, heldTypical } = splitRcdApplyRows(rows);
  return {
    heldTypical,
    apply: apply.filter(
      (r) => String(r?.rcd_group || "") === "typical_layouts" || _cueHasMeasure(r),
    ),
  };
}

/** Group counts for the rows that filled this bid. Not the project package. */
function _paramsFromThisBid(rows) {
  const counts = {};
  for (const row of _rowsThatFillDraft(rows).apply) {
    const group = String(row?.rcd_group || "").trim();
    if (!group) continue;
    counts[group] = (counts[group] || 0) + 1;
  }
  return counts;
}

function _projectFromOpts(opts) {
  const prefix = String(
    (typeof opts?.getPrefix === "function" ? opts.getPrefix() : "") ||
      bidContext.get?.()?.keyPrefix ||
      bidContext.get?.()?.key_prefix ||
      "",
  ).trim();
  const resolved = resolveProjectBidFromPrefix(prefix);
  if (prefix && resolved.project) return resolved;
  return { project: "", bid: "" };
}

async function _postApplyDraft({ project, rows, gatewayFetch }) {
  const gw = gatewayFetch || _defaultGatewayFetch;
  return gw("/v1/rcd/apply-proposals", {
    method: "POST",
    body: JSON.stringify({ project_slug: project, proposals: _proposalRows(rows) }),
  });
}

async function _postApplyPublished({ project, keyPrefix, gatewayFetch }) {
  const gw = gatewayFetch || _defaultGatewayFetch;
  return gw("/v1/rcd/apply-published-proposals", {
    method: "POST",
    body: JSON.stringify({
      project_slug: project,
      ...(keyPrefix ? { key_prefix: keyPrefix } : {}),
    }),
  });
}

/**
 * Hollow / empty RCD pathways: scrape honesty, Bid Review, optional Apply.
 * Ingest-form scroll stays secondary so the table is not taught as typing.
 * @param {object} opts
 * @param {HTMLElement} opts.host
 * @param {(tag: string, opts?: object, kids?: any) => HTMLElement} opts.el
 * @param {(s: string) => string} [opts.tr]
 * @param {boolean} [opts.hasOperator]
 * @param {boolean} [opts.bidReviewPrimary]
 * @param {() => void} [opts.onIngestClick]
 * @param {string} [opts.manifestUrl]
 * @param {object} [opts.urls]
 * @param {() => string} [opts.getPrefix]
 * @param {(path: string, init?: object) => Promise<Response>} [opts.gatewayFetch]
 * @param {(url: string) => Promise<{ ok?: boolean, text?: string }>} [opts.fetchText]
 */
export function appendRcdScrapePathways(opts) {
  const { host, el } = opts || {};
  if (!host || typeof el !== "function") return host || null;
  const t = typeof opts.tr === "function" ? opts.tr : tr;
  const pathBtn = typeof opts.pathwayButton === "function" ? opts.pathwayButton : pathwayButton;

  host.dataset.rcdScrapePath = "1";
  appendRcdBidReviewPathway({
    host,
    el,
    pathwayButton: pathBtn,
    tr: t,
    primary: opts.bidReviewPrimary !== false,
  });

  if (opts.hasOperator && typeof opts.onIngestClick === "function") {
    host.appendChild(
      pathBtn(t("Attach RCD CSV (fallback) →"), { id: "rcd" }, {
        onClick: opts.onIngestClick,
      }),
    );
  }

  const applyHost = el("div", { cls: "ea-rcd-apply" });
  applyHost.dataset.rcdProposalApply = "1";
  host.appendChild(applyHost);
  return _mountApply(applyHost, el, t, pathBtn, opts);
}

async function _mountApply(applyHost, el, t, pathBtn, opts) {
  const csvUrl = rcdProposalCsvUrl({
    urls: opts.urls || _bidUrls(),
    manifestUrl: opts.manifestUrl || "",
  });
  const fetchText = opts.fetchText || ((u) => fetchArtifactText(u));
  let rows = [];
  if (csvUrl) {
    try {
      const res = await fetchText(csvUrl);
      if (res && res.ok && res.text) {
        rows = _proposalRows(parseDelimited(res.text, { maxRows: 5000 }).rows || []);
      }
    } catch {
      rows = [];
    }
  }
  if (!applyHost.parentNode) return;
  const { project } = _projectFromOpts(opts);
  const prefix = String(
    (typeof opts.getPrefix === "function" ? opts.getPrefix() : "") || "",
  ).trim();
  const publishedKey = rcdPublishedApplyKey(project, prefix);
  const tryPublished =
    shouldAutoApplyRcdDraft({
      hollow: opts.autoApply !== false,
      hasOperator: Boolean(opts.hasOperator),
      proposalCount: 1,
    }) &&
    Boolean(project) &&
    !_autoApplied.has(publishedKey);

  const status = el("div", { cls: "vcat-hint rcd-ingest-status" });
  const paintTable = (nextRows) => {
    appendRcdDraftTable(applyHost, { el, tr: t, rows: nextRows });
  };
  const paintApplied = (body, n, auto) => {
    // The CSV the person was reading wins over the apply echo. The echo
    // repeats sniffed sheet codes and drops the keyword hit (FW-44).
    // Its params are the project package — another bid's counts (FW-46).
    const echoed =
      body?.proposals ||
      body?.descriptor?.paramRows ||
      body?.descriptor?.param_rows;
    const tableRows = rows.length ? rows : echoed;
    paintTable(tableRows);
    if (body?.descriptor) {
      try {
        const desc = body.descriptor;
        const claimed = String(desc.keyPrefix || desc.key_prefix || "").replace(/^\/+|\/+$/g, "");
        const opened = prefix.replace(/\/+$/g, "");
        if (!(opened && claimed && claimed !== opened)) {
          const stamped = opened
            ? { ...desc, scope: "open_bid", keyPrefix: claimed || opened }
            : desc;
          if (tableRows?.length) {
            const next = { ...stamped, paramRows: tableRows };
            if (rows.length) next.params = _paramsFromThisBid(rows);
            setRcd(next);
          } else {
            setRcd(stamped);
          }
        }
      } catch {
        /* store refresh is best-effort */
      }
    }
    status.dataset.rcdAutoApplied = auto ? "1" : "0";
    status.textContent = t(
      "Applied {n} RCD¹ rows as draft — you still approve.",
    ).replace("{n}", String(n));
  };
  const runPublished = async ({ auto } = {}) => {
    status.textContent = t("Loading published Process RCD¹ as draft…");
    try {
      const r = await _postApplyPublished({
        project,
        keyPrefix: prefix,
        gatewayFetch: opts.gatewayFetch,
      });
      if (r.status === 403) {
        status.textContent = t("Operator role required to apply RCD proposals.");
        applyHost.appendChild(pathBtn(t("Open Help →"), { id: "help" }));
        return false;
      }
      if (r.status === 422) {
        status.textContent = t(RCD_EMPTY_NO_PROPOSALS_LINE);
        appendRcdEmptyHonesty({
          host: applyHost,
          el,
          pathwayButton: pathBtn,
          tr: t,
          includeLine: false,
          primary: false,
          ...(Object.prototype.hasOwnProperty.call(opts, "urls")
            ? { urls: opts.urls }
            : {}),
          ...(Object.prototype.hasOwnProperty.call(opts, "extraction")
            ? { extraction: opts.extraction }
            : {}),
        });
        _ensurePublishedRetry();
        return false;
      }
      if (!r.ok) {
        status.textContent = `HTTP ${r.status}`;
        _ensurePublishedRetry();
        return false;
      }
      const body = await r.json();
      const n = body?.applied?.proposal_count || 0;
      // Process may already have written the draft. Adopt it — do not leave
      // the table on "none ingested" just because apply was a no-op.
      if (!n && body?.applied?.reason === "rcd1_has_rows") {
        paintApplied(body, n, auto);
        status.textContent = t("RCD¹ already has rows — you still approve.");
        return true;
      }
      paintApplied(body, n, auto);
      return true;
    } catch (e) {
      status.textContent = String(e?.message || e);
      _ensurePublishedRetry();
      return false;
    }
  };
  const _ensurePublishedRetry = () => {
    if (applyHost.querySelector("[data-rcd-apply-published]")) return;
    const retry = el("button", {
      cls: "vcat-btn rcd-apply-published",
      text: t("Load Process RCD¹ as draft →"),
    });
    retry.type = "button";
    retry.dataset.rcdApplyPublished = "1";
    retry.addEventListener("click", () => {
      void runPublished({ auto: false });
    });
    applyHost.appendChild(retry);
  };

  if (!rows.length) {
    const reconManifest = opts.manifest || bidContext.get?.()?.manifest;
    if (reconManifest) {
      rows = _proposalRows(reconstructionRcdProposals(reconManifest));
    }
  }
  if (!rows.length) {
    if (!tryPublished) {
      appendRcdEmptyHonesty({
        host: applyHost,
        el,
        pathwayButton: pathBtn,
        tr: t,
        ...(Object.prototype.hasOwnProperty.call(opts, "urls")
          ? { urls: opts.urls }
          : {}),
        ...(Object.prototype.hasOwnProperty.call(opts, "extraction")
          ? { extraction: opts.extraction }
          : {}),
      });
      if (opts.hasOperator && project) {
        applyHost.appendChild(status);
        _ensurePublishedRetry();
      }
      return;
    }
    applyHost.appendChild(status);
    _autoApplied.add(publishedKey);
    return runPublished({ auto: true }).then((ok) => {
      if (!ok) _autoApplied.delete(publishedKey);
    });
  }
  paintTable(rows);
  const { apply: applyRows, heldTypical } = _rowsThatFillDraft(rows);
  applyHost.appendChild(
    el("p", {
      cls: "vcat-hint",
      text: t(
        "Process extracted these RCD¹ rows from PDF notes and folded table cells (cues plus GLM when a publish-droplet LLM key is set; the gateway chat key does not reach Process; LUXON_BID_DOC_LLM=0 turns it off). Empty tables load them as draft — you still approve. Graph reads tagged RCD tables; it does not scrape cells.",
      ),
    }),
  );
  paintRcdApplyOnmHeldLine(applyHost, heldTypical.length, { tr: t, pathwayButton: pathBtn });
  if (!applyRows.length) {
    applyHost.appendChild(status);
    return;
  }
  const btn = el("button", {
    cls: "vcat-btn rcd-ingest-save",
    text: t("Apply {n} RCD proposals (draft)").replace("{n}", String(applyRows.length)),
  });
  btn.type = "button";
  btn.dataset.rcdApplyProposals = "1";
  const runApply = async ({ auto } = {}) => {
    btn.disabled = true;
    status.textContent = auto
      ? t("Loading Process RCD¹ into the table as draft…")
      : t("Applying draft RCD¹…");
    try {
      if (!project) {
        status.textContent = t("Open a published bid first (Versions).");
        applyHost.appendChild(pathBtn(t("Open Versions →"), { id: "versions" }));
        btn.disabled = false;
        return false;
      }
      const r = await _postApplyDraft({
        project,
        rows: applyRows,
        gatewayFetch: opts.gatewayFetch,
      });
      if (r.status === 403) {
        status.textContent = t("Operator role required to apply RCD proposals.");
        applyHost.appendChild(pathBtn(t("Open Help →"), { id: "help" }));
        return false;
      }
      if (r.status === 422) {
        const detail = await r.json().catch(() => ({}));
        status.textContent = String(detail.detail || t("No recognised RCD proposals to apply."));
        return false;
      }
      if (!r.ok) {
        status.textContent = `HTTP ${r.status}`;
        return false;
      }
      const body = await r.json();
      paintApplied(body, body?.applied?.proposal_count || applyRows.length, auto);
      return true;
    } catch (e) {
      status.textContent = String(e?.message || e);
      return false;
    } finally {
      btn.disabled = false;
    }
  };
  btn.addEventListener("click", () => {
    void runApply({ auto: false });
  });
  applyHost.append(btn, status);
  const key = rcdAutoApplyKey(project, applyRows);
  if (
    shouldAutoApplyRcdDraft({
      hollow: opts.autoApply !== false,
      hasOperator: Boolean(opts.hasOperator),
      proposalCount: applyRows.length,
    }) &&
    project &&
    !_autoApplied.has(key)
  ) {
    _autoApplied.add(key);
    return runApply({ auto: true }).then((ok) => {
      if (!ok) _autoApplied.delete(key);
    });
  }
}

export { rcdManualAuthorshipLine };

export default { rcdProposalCsvUrl, appendRcdScrapePathways };
