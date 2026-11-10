/**
 * Reuse Galaxy — Move 1 visualization for manufacturable-type reuse.
 *
 * Reads ``reuse_catalogue.csv`` (manifest key
 * ``viewer.outputArtifacts.reuseCatalogueCsv``) and renders every
 * manufacturable IFC type as a node sized by ``instance_count``,
 * coloured by ``reuse_class``, with merge-candidate edges to their
 * ``merge_into`` target labelled ``−{mt_reduction} M_t``.
 *
 * Self-contained: injects its own CSS, ships a tiny CSV parser, and
 * exposes ``mountReuseGalaxy(container, csvUrl)`` for standalone demos
 * Drawer panel mount lives in ``reuse_galaxy_panel_mount.js`` (budget).
 */

import { friendlyErrorLine } from "../error_messages.js";
import { fetchWithDeadline } from "../fetch_deadline.js";
import { pathwayButton } from "../pathway_button.js";

const STYLE_ID = "reuse-galaxy-styles";

export const REUSE_CLASS_COLORS = Object.freeze({
  catalogue: "#5ec06d",
  reusable: "#f0a14b",
  bespoke: "#e95c5c",
});

export const REUSE_CLASS_LABELS = Object.freeze({
  catalogue: "Catalogue",
  reusable: "Reusable",
  bespoke: "Bespoke",
});

const REUSE_GALAXY_CSS = `.reuse-galaxy-panel{display:flex;flex-direction:column;gap:.45rem;height:100%;min-height:0;color:#e8eaed;font-size:var(--lux-fs-xs,0.8rem)}.reuse-galaxy-header h4{margin:0;font-size:var(--lux-fs-md,1rem);color:#fff}.reuse-galaxy-subtitle,.reuse-galaxy-detail-placeholder{font-size:var(--lux-fs-xs,0.8rem);color:#9aa0a6;line-height:1.4}.reuse-galaxy-status{font-size:var(--lux-fs-xs,0.8rem);padding:.25rem .45rem;border-radius:3px;background:#2a2d35;color:#9aa0a6}.reuse-galaxy-empty{padding:.6rem .45rem;color:#9aa0a6;font-size:var(--lux-fs-xs,0.8rem)}.reuse-galaxy-body{flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,1fr) minmax(180px,34%);gap:.45rem}.reuse-galaxy-canvas-wrap{min-height:0;border:1px solid #333;border-radius:4px;background:#161920;overflow:hidden;position:relative}.reuse-galaxy-svg{display:block;width:100%;height:100%;min-height:280px}.reuse-galaxy-node{cursor:pointer;stroke:rgba(255,255,255,.12);stroke-width:1}.reuse-galaxy-node.is-selected{stroke:#8ab4f8;stroke-width:2}.reuse-galaxy-node-label{fill:#f0f4f8;font-size:var(--lux-fs-xs,0.8rem);pointer-events:none;text-anchor:middle}.reuse-galaxy-edge{fill:none;stroke:rgba(138,180,248,.55);stroke-width:1.2;stroke-dasharray:4 3}.reuse-galaxy-edge-label{fill:#8ab4f8;font-size:var(--lux-fs-xs,0.8rem);pointer-events:none}.reuse-galaxy-detail{min-height:0;overflow:auto;border:1px solid #333;border-radius:4px;background:#1f232b;padding:.5rem .55rem}.reuse-galaxy-detail h5{margin:0 0 .35rem;font-size:var(--lux-fs-xs,0.8rem);color:#fff}.reuse-galaxy-detail dl{margin:0;display:grid;grid-template-columns:auto 1fr;gap:.2rem .55rem;font-size:var(--lux-fs-xs,0.8rem)}.reuse-galaxy-detail dt{color:#9aa0a6;margin:0}.reuse-galaxy-detail dd{margin:0;color:#e8eaed;word-break:break-word}.reuse-galaxy-legend{display:flex;flex-wrap:wrap;gap:.55rem .85rem;font-size:var(--lux-fs-xs,0.8rem);color:#c1c5cc}.reuse-galaxy-legend-item{display:inline-flex;align-items:center;gap:.35rem}.reuse-galaxy-legend-swatch{width:.65rem;height:.65rem;border-radius:999px;flex-shrink:0}.reuse-galaxy-intel{display:flex;flex-wrap:wrap;gap:.4rem .9rem;padding:.4rem .45rem;border-top:1px solid #2a2d35;font-size:var(--lux-fs-xs,0.8rem);color:#c1c5cc}.reuse-galaxy-intel-item strong{color:#f0f4f8;font-weight:600}@media (max-width:719px){.reuse-galaxy-body{grid-template-columns:1fr}}`;

function ensureStyles() {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;
  const styleEl = document.createElement("style");
  styleEl.id = STYLE_ID;
  styleEl.textContent = REUSE_GALAXY_CSS;
  document.head.appendChild(styleEl);
}

function el(tag, opts = {}) {
  const node = document.createElement(tag);
  if (opts.text != null) node.textContent = opts.text;
  if (opts.cls) node.className = opts.cls;
  if (opts.title) node.title = opts.title;
  if (opts.html != null) node.innerHTML = opts.html;
  if (opts.attrs) {
    for (const [k, v] of Object.entries(opts.attrs)) node.setAttribute(k, v);
  }
  return node;
}

const SVG_NS = "http://www.w3.org/2000/svg";

function svgEl(tag, opts = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  if (opts.text != null) node.textContent = opts.text;
  if (opts.cls) node.setAttribute("class", opts.cls);
  if (opts.attrs) {
    for (const [k, v] of Object.entries(opts.attrs)) node.setAttribute(k, v);
  }
  return node;
}

/** Tiny CSV parser — same forgiving shape as components_panel.js. */
export function parseReuseCatalogueCsv(text, maxRows = 5000) {
  const lines = String(text || "")
    .trim()
    .split(/\r?\n/)
    .filter(Boolean);
  if (!lines.length) return { headers: [], rows: [] };
  const headers = lines[0]
    .split(",")
    .map((h) => h.trim().replace(/^"|"$/g, ""));
  const rows = [];
  for (let i = 1; i < lines.length && rows.length < maxRows; i++) {
    const cols = lines[i].split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
    const row = {};
    headers.forEach((h, j) => {
      row[h] = cols[j] ?? "";
    });
    rows.push(row);
  }
  return { headers, rows };
}

/**
 * Normalize parsed CSV rows into typed catalogue entries.
 * @param {Array<Record<string, string>>} rows
 */
export function parseReuseCatalogueRows(rows) {
  const list = Array.isArray(rows) ? rows : [];
  return list.map((r) => {
    const reuseClass = String(r.reuse_class || "bespoke").trim().toLowerCase();
    return {
      ifcType: String(r.ifc_type || "").trim(),
      instanceCount: Number.parseInt(String(r.instance_count || "0"), 10) || 0,
      sceneCount: Number.parseInt(String(r.scene_count || "0"), 10) || 0,
      reuseClass: reuseClass in REUSE_CLASS_COLORS ? reuseClass : "bespoke",
      representativeRatePhp: String(r.representative_rate_php || "").trim(),
      maturityBest: String(r.maturity_best || "").trim(),
      mergeCandidate: String(r.merge_candidate || "").trim().toLowerCase() === "true",
      mergeInto: String(r.merge_into || "").trim(),
      mtReduction: Number.parseInt(String(r.mt_reduction || "0"), 10) || 0,
      sampleIds: String(r.sample_ids || "")
        .split("|")
        .map((s) => s.trim())
        .filter(Boolean),
    };
  });
}

/**
 * Compact rollup for the status line.
 * @param {ReturnType<typeof parseReuseCatalogueRows>} entries
 */
export function summarizeReuseCatalogue(entries) {
  const list = Array.isArray(entries) ? entries : [];
  const byClass = { catalogue: 0, reusable: 0, bespoke: 0 };
  let totalInstances = 0;
  let mergeCandidates = 0;
  let potentialMtReduction = 0;
  for (const e of list) {
    byClass[e.reuseClass] = (byClass[e.reuseClass] || 0) + 1;
    totalInstances += e.instanceCount;
    if (e.mergeCandidate) {
      mergeCandidates += 1;
      potentialMtReduction += e.mtReduction;
    }
  }
  return {
    typeCount: list.length,
    totalInstances,
    byClass,
    mergeCandidates,
    potentialMtReduction,
  };
}

/**
 * Compact rollup of part_vendor_options.csv rows (finish-off roadmap).
 * @param {Array<Record<string, string>>} rows
 */
export function summarizePartVendorOptions(rows) {
  const list = Array.isArray(rows) ? rows : [];
  const parts = new Set();
  const proven = new Set();
  const track = new Set();
  for (const r of list) {
    const pt = String(r.part_type_id || "").trim();
    if (!pt) continue;
    parts.add(pt);
    if (String(r.performance_class || "").trim().toLowerCase() === "proven") proven.add(pt);
    const basis = String(r.match_basis || "").trim();
    if (basis && basis !== "envelope_only") track.add(pt);
  }
  return {
    partTypes: parts.size,
    totalOptions: list.length,
    partsWithProvenVendor: proven.size,
    partsWithTrackRecord: track.size,
  };
}

/**
 * Compact rollup of assembly_catalogue.csv rows (finish-off roadmap).
 * @param {Array<Record<string, string>>} rows
 */
export function summarizeAssemblyCatalogue(rows) {
  const list = Array.isArray(rows) ? rows : [];
  let totalInstances = 0;
  let mergeCandidates = 0;
  const byClass = { catalogue: 0, reusable: 0, bespoke: 0 };
  for (const r of list) {
    totalInstances += Number.parseInt(String(r.instance_count || "0"), 10) || 0;
    if (String(r.merge_candidate || "").trim().toLowerCase() === "true") mergeCandidates += 1;
    const cls = String(r.reuse_class || "bespoke").trim().toLowerCase();
    if (cls in byClass) byClass[cls] += 1;
  }
  return {
    assemblyTypes: list.length,
    totalInstances,
    mergeCandidates,
    byClass,
  };
}

export function reuseClassColor(reuseClass) {
  const key = String(reuseClass || "").trim().toLowerCase();
  return REUSE_CLASS_COLORS[key] || REUSE_CLASS_COLORS.bespoke;
}

/**
 * Deterministic spiral circle-packing layout sized by instance_count.
 * @param {ReturnType<typeof parseReuseCatalogueRows>} entries
 * @param {{ width?: number, height?: number }} [opts]
 */
export function layoutGalaxyNodes(entries, opts = {}) {
  const width = opts.width || 640;
  const height = opts.height || 420;
  const padding = 14;
  const minR = 7;
  const maxR = 34;

  const sorted = [...(Array.isArray(entries) ? entries : [])].sort(
    (a, b) => b.instanceCount - a.instanceCount || a.ifcType.localeCompare(b.ifcType),
  );
  const maxInst = Math.max(1, ...sorted.map((e) => e.instanceCount));

  /** @type {Array<ReturnType<typeof parseReuseCatalogueRows>[number] & { r: number, x: number, y: number }>} */
  const nodes = sorted.map((e) => {
    const t = e.instanceCount / maxInst;
    const r = minR + t * (maxR - minR);
    return { ...e, r, x: width / 2, y: height / 2 };
  });

  for (let i = 1; i < nodes.length; i++) {
    const node = nodes[i];
    let placed = false;
    for (let step = 0; step < 360 * 10 && !placed; step++) {
      const angle = step * 0.42;
      const dist = 18 + step * 0.75;
      const cx = width / 2 + Math.cos(angle) * dist;
      const cy = height / 2 + Math.sin(angle) * dist;
      if (cx - node.r < padding || cx + node.r > width - padding) continue;
      if (cy - node.r < padding || cy + node.r > height - padding) continue;
      let ok = true;
      for (let j = 0; j < i; j++) {
        const other = nodes[j];
        const dx = cx - other.x;
        const dy = cy - other.y;
        const minDist = node.r + other.r + 5;
        if (dx * dx + dy * dy < minDist * minDist) {
          ok = false;
          break;
        }
      }
      if (ok) {
        node.x = cx;
        node.y = cy;
        placed = true;
      }
    }
    if (!placed) {
      const col = i % 6;
      const row = Math.floor(i / 6);
      node.x = padding + col * (maxR * 2 + 10) + node.r;
      node.y = padding + row * (maxR * 2 + 10) + node.r;
    }
  }

  const byType = Object.fromEntries(nodes.map((n) => [n.ifcType, n]));
  const edges = [];
  for (const n of nodes) {
    if (n.mergeCandidate && n.mergeInto) {
      const target = byType[n.mergeInto];
      if (target && target.ifcType !== n.ifcType) {
        edges.push({ from: n, to: target, mtReduction: n.mtReduction });
      }
    }
  }

  return { nodes, edges, width, height };
}

function formatRate(rate) {
  const raw = String(rate || "").trim();
  if (!raw) return "—";
  const n = Number(raw);
  return Number.isFinite(n) ? `₱${n.toLocaleString(undefined, { maximumFractionDigits: 2 })}` : raw;
}

function renderDetail(host, entry) {
  host.innerHTML = "";
  if (!entry) {
    host.appendChild(
      el("div", {
        cls: "reuse-galaxy-detail-placeholder",
        text: "Hover or click a type node to inspect reuse class, rates, and merge suggestions.",
      }),
    );
    return;
  }

  host.appendChild(el("h5", { text: entry.ifcType || "Unknown type" }));
  const dl = el("dl");
  const addRow = (label, value) => {
    dl.appendChild(el("dt", { text: label }));
    dl.appendChild(el("dd", { text: value }));
  };

  const pill = el("span", {
    cls: "luxon-pill luxon-pill--idle",
    text: REUSE_CLASS_LABELS[entry.reuseClass] || entry.reuseClass,
    attrs: { "data-luxon-pill": "idle" },
  });
  pill.style.background = reuseClassColor(entry.reuseClass);
  pill.style.color = "#12141a";
  const classDd = el("dd");
  classDd.appendChild(pill);
  dl.appendChild(el("dt", { text: "Reuse class" }));
  dl.appendChild(classDd);

  addRow("Instances", String(entry.instanceCount));
  addRow("Scenes", String(entry.sceneCount));
  addRow("Rate (PHP)", formatRate(entry.representativeRatePhp));
  addRow("Maturity", entry.maturityBest || "—");

  if (entry.mergeCandidate && entry.mergeInto) {
    addRow(
      "Merge suggestion",
      `Fold into ${entry.mergeInto} (−${entry.mtReduction} M_t)`,
    );
  } else {
    addRow("Merge suggestion", "—");
  }

  if (entry.sampleIds?.length) {
    addRow(
      "Sample IDs",
      entry.sampleIds.slice(0, 6).join(", ") +
        (entry.sampleIds.length > 6 ? ` (+${entry.sampleIds.length - 6} more)` : ""),
    );
  }

  host.appendChild(dl);

  // Outbound pathways so the galaxy isn't a terminus.
  const actions = el("div", { cls: "reuse-galaxy-detail-actions" });
  actions.appendChild(pathwayButton("Open STEP library →", { id: "components" }));
  actions.appendChild(
    pathwayButton("Vendor options →", {
      id: "vendor_catalog",
      partTypeId: String(entry.partTypeId || entry.ifcType || ""),
    }),
  );
  host.appendChild(actions);
}

function renderLegend(host) {
  host.innerHTML = "";
  for (const key of ["catalogue", "reusable", "bespoke"]) {
    const item = el("span", { cls: "reuse-galaxy-legend-item" });
    const swatch = el("span", { cls: "reuse-galaxy-legend-swatch" });
    swatch.style.background = REUSE_CLASS_COLORS[key];
    item.appendChild(swatch);
    item.appendChild(document.createTextNode(REUSE_CLASS_LABELS[key]));
    host.appendChild(item);
  }
  host.appendChild(
    el("span", {
      cls: "reuse-galaxy-legend-item",
      text: "Dashed edges = proposed type merge",
    }),
  );
}

/**
 * Pure renderer — lays out nodes and wires hover/click detail.
 *
 * @param {HTMLElement} host
 * @param {ReturnType<typeof parseReuseCatalogueRows>} entries
 * @param {{ loading?: boolean, error?: unknown, emptyText?: string, selectedType?: string }} [opts]
 */
export function renderReuseGalaxy(host, entries, opts = {}) {
  if (!host) return { selectType: () => {} };
  ensureStyles();
  host.innerHTML = "";

  const panel = el("div", { cls: "reuse-galaxy-panel" });
  const header = el("div", { cls: "reuse-galaxy-header" });
  header.appendChild(el("h4", { text: "Reuse galaxy" }));
  header.appendChild(
    el("div", {
      cls: "reuse-galaxy-subtitle",
      text:
        "Manufacturable IFC types sized by scene instances. Colour shows reuse class; dashed edges flag merge candidates.",
    }),
  );
  panel.appendChild(header);

  const status = el("div", { cls: "reuse-galaxy-status" });
  panel.appendChild(status);

  if (opts.loading) {
    status.textContent = "Loading reuse catalogue…";
    host.appendChild(panel);
    return { selectType: () => {} };
  }
  if (opts.error) {
    status.textContent = String(opts.error);
    host.appendChild(panel);
    return { selectType: () => {} };
  }

  const list = Array.isArray(entries) ? entries : [];
  if (!list.length) {
    status.textContent =
      opts.emptyText || "No reuse catalogue on this publish. Re-publish to populate reuse_catalogue.csv.";
    const empty = el("div", { cls: "reuse-galaxy-empty", text: status.textContent });
    empty.appendChild(pathwayButton("Open Versions →", { id: "versions" }));
    panel.appendChild(empty);
    host.appendChild(panel);
    return { selectType: () => {} };
  }

  const summary = summarizeReuseCatalogue(list);
  status.textContent =
    `${summary.typeCount} type${summary.typeCount === 1 ? "" : "s"} · ` +
    `${summary.totalInstances} instance${summary.totalInstances === 1 ? "" : "s"} · ` +
    `${summary.mergeCandidates} merge candidate${summary.mergeCandidates === 1 ? "" : "s"}` +
    (summary.potentialMtReduction
      ? ` (−${summary.potentialMtReduction} M_t potential)`
      : "");

  const body = el("div", { cls: "reuse-galaxy-body" });
  const canvasWrap = el("div", { cls: "reuse-galaxy-canvas-wrap" });
  const detail = el("div", { cls: "reuse-galaxy-detail" });
  body.appendChild(canvasWrap);
  body.appendChild(detail);
  panel.appendChild(body);

  const legend = el("div", { cls: "reuse-galaxy-legend" });
  renderLegend(legend);
  panel.appendChild(legend);

  host.appendChild(panel);

  const layout = layoutGalaxyNodes(list);
  const svg = svgEl("svg", {
    cls: "reuse-galaxy-svg",
    attrs: {
      viewBox: `0 0 ${layout.width} ${layout.height}`,
      role: "img",
      "aria-label": "Reuse galaxy chart",
    },
  });

  const edgeLayer = svgEl("g");
  const nodeLayer = svgEl("g");
  svg.appendChild(edgeLayer);
  svg.appendChild(nodeLayer);
  canvasWrap.appendChild(svg);

  /** @type {Map<string, SVGCircleElement>} */
  const nodeEls = new Map();
  let selectedType = opts.selectedType || "";

  const selectType = (typeName) => {
    selectedType = typeName || "";
    for (const [type, circle] of nodeEls) {
      circle.classList.toggle("is-selected", type === selectedType);
    }
    const entry = list.find((e) => e.ifcType === selectedType) || null;
    renderDetail(detail, entry);
  };

  for (const edge of layout.edges) {
    const line = svgEl("line", {
      cls: "reuse-galaxy-edge",
      attrs: {
        x1: String(edge.from.x),
        y1: String(edge.from.y),
        x2: String(edge.to.x),
        y2: String(edge.to.y),
      },
    });
    edgeLayer.appendChild(line);

    const mx = (edge.from.x + edge.to.x) / 2;
    const my = (edge.from.y + edge.to.y) / 2;
    const label = svgEl("text", {
      cls: "reuse-galaxy-edge-label",
      text: `−${edge.mtReduction} M_t`,
      attrs: {
        x: String(mx),
        y: String(my - 4),
        "text-anchor": "middle",
      },
    });
    edgeLayer.appendChild(label);
  }

  for (const node of layout.nodes) {
    const circle = svgEl("circle", { cls: "reuse-galaxy-node" });
    circle.setAttribute("cx", String(node.x));
    circle.setAttribute("cy", String(node.y));
    circle.setAttribute("r", String(node.r));
    circle.setAttribute("fill", reuseClassColor(node.reuseClass));
    circle.dataset.ifcType = node.ifcType;
    if (node.mergeCandidate) {
      circle.setAttribute("stroke", "#8ab4f8");
      circle.setAttribute("stroke-width", "1.5");
    }
    circle.addEventListener("mouseenter", () => selectType(node.ifcType));
    circle.addEventListener("click", () => {
      selectType(node.ifcType);
      // A click is a deliberate "inspect this type's reuse" action (hover is
      // not), so it — and only it — emits the exploration signal. Best-effort:
      // the pure renderer stays testable; the side effect is injected by the
      // mount via opts.onExplore.
      if (typeof opts.onExplore === "function") {
        try {
          opts.onExplore(node.ifcType);
        } catch {
          /* explore callback is best-effort */
        }
      }
    });
    nodeLayer.appendChild(circle);
    nodeEls.set(node.ifcType, circle);

    if (node.r >= 14) {
      const short =
        node.ifcType.length > 14 ? `${node.ifcType.slice(0, 12)}…` : node.ifcType;
      const label = svgEl("text", {
        cls: "reuse-galaxy-node-label",
        text: short,
        attrs: {
          x: String(node.x),
          y: String(node.y + 3),
        },
      });
      label.setAttribute("title", node.ifcType);
      nodeLayer.appendChild(label);
    }
  }

  selectType(selectedType);
  return { selectType };
}

async function fetchReuseCatalogueRows(csvUrl) {
  const url = String(csvUrl || "").trim();
  if (!url) {
    return { ok: false, reason: "no_url", rows: [] };
  }
  const r = await fetchWithDeadline(url, { mode: "cors", cache: "no-store" });
  if (!r.ok) {
    return { ok: false, reason: r.status === 404 ? "not_found" : "http", status: r.status, rows: [] };
  }
  const parsed = parseReuseCatalogueCsv(await r.text());
  return { ok: true, rows: parseReuseCatalogueRows(parsed.rows) };
}

/**
 * Render the compact part/vendor + assembly intelligence strip beneath the
 * galaxy. Pure DOM; no-op (clears) when both summaries are absent.
 *
 * @param {HTMLElement} host
 * @param {{ partVendor?: ReturnType<typeof summarizePartVendorOptions>, assembly?: ReturnType<typeof summarizeAssemblyCatalogue> }} data
 */
export function renderPartAssemblyStrip(host, data = {}) {
  if (!host) return;
  host.innerHTML = "";
  const { partVendor, assembly } = data;
  const items = [];
  if (partVendor && partVendor.partTypes) {
    items.push(
      `<span class="reuse-galaxy-intel-item">Parts: <strong>${partVendor.partTypes}</strong> type(s) · ` +
        `<strong>${partVendor.partsWithProvenVendor}</strong> with a proven vendor · ` +
        `<strong>${partVendor.totalOptions}</strong> vendor option(s)</span>`,
    );
  }
  if (assembly && assembly.assemblyTypes) {
    items.push(
      `<span class="reuse-galaxy-intel-item">Assemblies: <strong>${assembly.assemblyTypes}</strong> type(s) · ` +
        `<strong>${assembly.totalInstances}</strong> instance(s) · ` +
        `<strong>${assembly.mergeCandidates}</strong> consolidation candidate(s)</span>`,
    );
  }
  if (!items.length) return;
  const strip = el("div", { cls: "reuse-galaxy-intel", html: items.join("") });
  host.appendChild(strip);
  if (assembly && assembly.assemblyTypes) {
    host.appendChild(pathwayButton("Promote kits in Loop Monitor →", { id: "loop_monitor" }));
  }
}

/**
 * Fetch + render into an arbitrary container (standalone demo entrypoint).
 *
 * @param {HTMLElement} container
 * @param {string} csvUrl  public HTTPS URL of reuse_catalogue.csv
 * @returns {{ refresh: () => Promise<void>, dispose: () => void }}
 */
export function mountReuseGalaxy(container, csvUrl, opts = {}) {
  if (!container) return { refresh: async () => {}, dispose: () => {} };

  let disposed = false;
  const refresh = async () => {
    if (disposed) return;
    renderReuseGalaxy(container, [], { loading: true });
    try {
      const result = await fetchReuseCatalogueRows(csvUrl);
      if (disposed) return;
      if (result.reason === "no_url") {
        renderReuseGalaxy(container, [], {
          emptyText: "Provide a reuse_catalogue.csv URL (?csv=…) to load the galaxy.",
        });
        return;
      }
      if (result.reason === "not_found") {
        renderReuseGalaxy(container, [], {
          emptyText: "No reuse catalogue on this publish.",
        });
        return;
      }
      if (!result.ok) {
        renderReuseGalaxy(container, [], {
          error: friendlyErrorLine(`HTTP ${result.status}`, { action: "loading reuse catalogue" }),
        });
        return;
      }
      renderReuseGalaxy(container, result.rows, { onExplore: opts.onExplore });
    } catch (e) {
      if (!disposed) {
        renderReuseGalaxy(container, [], {
          error: friendlyErrorLine(e, { action: "loading reuse catalogue" }),
        });
      }
    }
  };

  void refresh();
  return {
    refresh,
    dispose: () => {
      disposed = true;
      container.innerHTML = "";
    },
  };
}
