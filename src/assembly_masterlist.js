/**
 * Platform Command — project Assembly masterlist (Form · Formless · Fix).
 * Net publish-minted ID + MEP coverage from runtime. Progressive disclosure
 * with filter chips; never invents rows.
 */

import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";
import {
  ASSEMBLY_MASTERLIST_BRIDGE,
  ASSEMBLY_MASTERLIST_ONE_LINER,
  FORMED_FORMLESS_HEURISTIC_FACE,
  FFF_OFFSITE_SCOPE_FACE,
  FFF_OFFSITE_SCOPE_BRIDGE,
  FFF_ID_MEP_FACE,
  FFF_NAME_VS_MODALITY_FACE,
  FFF_WIP_DO_THIS_LABEL,
  isSosPatternGreen,
} from "./sos_doctrine.js";
import { showNextStep } from "./next_steps/index.js";
import { dfmaState } from "./state/stores.js";
import { modalityColorForRow } from "./step_modality_color.js";
import {
  FFF_TOLERANCE_GAP_NOTE,
  getFffLensSpec,
  setActiveFffLens,
} from "./fff_isolation_lens.js";
import { REPROCESS_IN_VERSIONS_LABEL } from "./opened_climb_pathways.js";

/** Honesty: masterlist is project-net coverage — not one STP file. */
export const ASSEMBLY_MASTERLIST_SCOPE_FACE =
  "Project net Form · Formless · Fix — not one STP file. Opening another .stp on the same project does not invent a new masterlist; Process must mint rows.";

/** Re-export climb face — names ≠ modality dictionary. */
export { FFF_NAME_VS_MODALITY_FACE };

const STYLE_ID = "luxon-assembly-masterlist-styles";

function ensureStyles(doc) {
  if (!doc || doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = [
    ".asm-masterlist{margin:10px 0 8px;border:1px solid var(--lux-border, #30343c);border-radius:8px;background:rgba(0,0,0,.18);overflow:hidden}",
    ".asm-masterlist__summary{cursor:pointer;list-style:none;padding:10px 12px;font-weight:700;font-size:var(--lux-fs-xs, 0.8rem);color:#e8eaed;user-select:none}",
    ".asm-masterlist__summary::-webkit-details-marker{display:none}",
    '.asm-masterlist__summary::before{content:"▸ ";color:#7a8aa0}',
    '.asm-masterlist[open]>.asm-masterlist__summary::before{content:"▾ "}',
    ".asm-masterlist__body{padding:0 12px 12px}",
    ".asm-masterlist__face,.asm-masterlist__empty,.asm-masterlist__meta{font-size:var(--lux-fs-xs, 0.8rem);line-height:1.4;margin:0 0 8px}",
    ".asm-masterlist__face{color:#a8b0ba}",
    ".asm-masterlist__empty{color:#c8d0da}",
    ".asm-masterlist__meta{color:#7a8aa0;margin:6px 0 0}",
    ".asm-masterlist__counts,.asm-masterlist__actions{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 8px}",
    ".asm-masterlist__actions{margin-top:6px}",
    ".asm-masterlist .luxon-pill{border:1px solid var(--lux-border, #3a3f48);background:transparent;color:#c8d0da;border-radius:999px;padding:3px 10px;font-size:var(--lux-fs-xs, 0.8rem);font-weight:600;cursor:pointer;font-family:inherit}",
    '.asm-masterlist .luxon-pill[aria-pressed="true"]{background:var(--lux-move-strong, #2c5fb8);border-color:var(--lux-move-strong, #2c5fb8);color:#fff}',
    ".asm-masterlist__table{width:100%;border-collapse:collapse;font-size:var(--lux-fs-xs, 0.8rem)}",
    ".asm-masterlist__table th{text-align:left;color:#9aa1ad;font-weight:600;padding:4px 6px;border-bottom:1px solid #2c2f36}",
    ".asm-masterlist__table td{padding:5px 6px;border-bottom:1px solid #242830;color:#e5e7eb;vertical-align:top}",
    ".asm-masterlist__mod{text-transform:uppercase;font-size:var(--lux-fs-xs, 0.8rem);letter-spacing:.04em;color:#9ab4d8;font-weight:700}",
  ].join("");
  doc.head.appendChild(style);
}

function el(doc, tag, opts = {}) {
  const node = doc.createElement(tag);
  if (opts.text != null) node.textContent = opts.text;
  if (opts.cls) node.className = opts.cls;
  if (opts.title) node.title = opts.title;
  if (opts.style) node.style.cssText = opts.style;
  if (opts.dataset) {
    for (const [k, v] of Object.entries(opts.dataset)) {
      node.dataset[k] = String(v);
    }
  }
  return node;
}

function modalityLabel(m) {
  if (m === "form") return tr("Form");
  if (m === "formless") return tr("Formless");
  if (m === "fix") return tr("Fix");
  return m || "—";
}

function _patternGreenNow() {
  try {
    return isSosPatternGreen(dfmaState.get()?.sosLadder);
  } catch {
    return false;
  }
}

/**
 * Kit face — the lens cannot lie (MVP_LIFT ship 2). A row without a kit
 * says why: `out_of_oc` (foundation / civil — on site, never a kit) or
 * `unread` (not the OC triad / no category). Never blank, never "structural"
 * by default.
 * @param {string|null|undefined} kit
 * @param {string|null|undefined} [note]
 */
function kitLabel(kit, note) {
  if (kit === "id") return tr("ID");
  if (kit === "mep") return tr("MEP");
  if (kit === "structural") return tr("structural");
  if (note === "out_of_oc") return tr("on site — out of OC");
  if (note === "unread" || kit === "other" || kit === "unread") return tr("kit unread");
  return "—";
}

/** @param {object|null|undefined} r */
function kitBucket(r) {
  if (r?.kit === "id" || r?.kit === "mep" || r?.kit === "structural") return r.kit;
  if (r?.kit_note === "out_of_oc") return "out";
  return "unset";
}

/**
 * @param {object|null|undefined} masterlist
 * @returns {{ present: boolean, rows: object[], counts: object, truncated: boolean, total: number, unclassified: number, libraryPresent: boolean, fixingPresent: boolean, hasKit: boolean }}
 */
export function normalizeAssemblyMasterlist(masterlist) {
  const m = masterlist && typeof masterlist === "object" ? masterlist : null;
  const counts = m?.counts && typeof m.counts === "object" ? m.counts : {};
  const rows = Array.isArray(m?.rows) ? m.rows : [];
  const total = Number(m?.total) || 0;
  // Never chrome "Form 0 · Formless 0 · Fix 0" from a headers-only stub.
  const present = Boolean(m?.present) && total > 0;
  return {
    present,
    libraryPresent: Boolean(m?.library_present ?? m?.libraryPresent),
    fixingPresent: Boolean(m?.fixing_present ?? m?.fixingPresent),
    truncated: Boolean(m?.truncated),
    unclassified: Math.max(0, Number(m?.unclassified) || 0),
    total,
    counts: {
      form: Number(counts.form) || 0,
      formless: Number(counts.formless) || 0,
      fix: Number(counts.fix) || 0,
    },
    rows,
    hasKit: rows.some((r) => r && (r.kit || r.kit_note)),
  };
}

/**
 * @param {HTMLElement} host
 * @param {object|null|undefined} masterlist  project assembly_masterlist payload
 * @param {{
 *   document?: Document,
 *   open?: boolean,
 *   bidOpened?: boolean,
 *   activeBidId?: string|null,
 * }} [opts]
 */
export function renderAssemblyMasterlist(host, masterlist, opts = {}) {
  if (!host) return;
  const doc = opts.document || host.ownerDocument || document;
  ensureStyles(doc);
  host.replaceChildren();

  const data = normalizeAssemblyMasterlist(masterlist);
  const bidOpened = Boolean(opts.bidOpened);
  const activeBidId = String(opts.activeBidId || "").trim();
  const details = el(doc, "details", {
    cls: "asm-masterlist",
    dataset: { assemblyMasterlist: "1" },
  });
  // Open when minted rows exist — operators should see the net result first.
  details.open = opts.open != null ? Boolean(opts.open) : data.present;

  const form = data.counts.form;
  const formless = data.counts.formless;
  const fix = data.counts.fix;
  // Counts only when rows exist — never invent chrome zeroes.
  const summaryText = data.present
    ? tr("Assembly masterlist — Form {f} · Formless {fl} · Fix {x}")
        .replace("{f}", String(form))
        .replace("{fl}", String(formless))
        .replace("{x}", String(fix))
    : tr("Assembly masterlist — not minted yet");

  const summary = el(doc, "summary", {
    cls: "asm-masterlist__summary",
    text: summaryText,
  });
  summary.title = tr(ASSEMBLY_MASTERLIST_ONE_LINER);
  details.appendChild(summary);

  const body = el(doc, "div", { cls: "asm-masterlist__body" });
  // Grammar (OC) then mint tempo (ID+MEP) — same two-tempo face as the hub.
  body.appendChild(
    el(doc, "p", {
      cls: "asm-masterlist__face",
      dataset: { fffOffsiteScope: "1" },
      text: tr(FFF_OFFSITE_SCOPE_FACE),
      title: tr(FFF_OFFSITE_SCOPE_BRIDGE),
    }),
  );
  body.appendChild(
    el(doc, "p", {
      cls: "asm-masterlist__face",
      dataset: { fffIdMep: "1" },
      text: tr(FFF_ID_MEP_FACE),
    }),
  );
  body.appendChild(
    el(doc, "p", {
      cls: "asm-masterlist__meta",
      dataset: { assemblyScope: "1" },
      text: tr(ASSEMBLY_MASTERLIST_SCOPE_FACE),
    }),
  );
  body.appendChild(
    el(doc, "p", {
      cls: "asm-masterlist__meta",
      dataset: { heuristicFace: "1" },
      text: tr(FORMED_FORMLESS_HEURISTIC_FACE),
    }),
  );
  body.appendChild(
    el(doc, "p", {
      cls: "asm-masterlist__meta",
      dataset: { nameVsModality: "1" },
      text: tr(FFF_NAME_VS_MODALITY_FACE),
    }),
  );

  if (!data.present) {
    let emptyMsg = tr(
      "No Form · Formless · Fix rows on this project yet. Bring in the interior and services kit, Request reprocess, Approve on Platform Command, then Open.",
    );
    if (data.libraryPresent && data.unclassified > 0) {
      emptyMsg = tr(
        "{n} families are not yet classified as Form or Formless. Promote Formless in Loop Monitor, or Reprocess the bid.",
      ).replace("{n}", String(data.unclassified));
    } else if (data.fixingPresent && !data.libraryPresent) {
      emptyMsg = tr(
        "RCD² artifact is present but no Fix rows yet (headers-only or incomplete). Author site instances in RCD, or mint Form / Formless via Request reprocess.",
      );
    }
    body.appendChild(
      el(doc, "p", {
        cls: "asm-masterlist__empty",
        text: emptyMsg,
      }),
    );
    const actions = el(doc, "div", { cls: "asm-masterlist__actions" });
    // Already on Platform Command after Open — do NOT bounce to Versions as #1.
    if (bidOpened) {
      actions.appendChild(
        pathwayButton(tr(FFF_WIP_DO_THIS_LABEL), { id: "manufacturing" }, {
          document: doc,
          next: true,
          primary: true,
        }),
      );
      actions.appendChild(
        pathwayButton(tr("Open STEP library →"), { id: "components" }, {
          document: doc,
        }),
      );
      actions.appendChild(
        pathwayButton(tr("Open Loop Monitor →"), { id: "loop_monitor" }, {
          document: doc,
          quiet: true,
        }),
      );
      actions.appendChild(
        pathwayButton(tr(REPROCESS_IN_VERSIONS_LABEL), { id: "versions" }, {
          document: doc,
          quiet: true,
        }),
      );
    } else {
      actions.appendChild(
        pathwayButton(tr("Open Versions →"), { id: "versions" }, {
          document: doc,
          primary: true,
        }),
      );
      actions.appendChild(
        pathwayButton(tr("Open STEP library →"), { id: "components" }, {
          document: doc,
        }),
      );
      actions.appendChild(
        pathwayButton(tr("Open RCD →"), { id: "rcd" }, {
          document: doc,
          quiet: true,
        }),
      );
    }
    body.appendChild(actions);
    body.appendChild(
      el(doc, "p", {
        cls: "asm-masterlist__meta",
        text: tr(ASSEMBLY_MASTERLIST_BRIDGE),
      }),
    );
    details.appendChild(body);
    // Empty: open so the pathway is visible without an extra click.
    details.open = true;
    host.appendChild(details);
    return;
  }

  if (data.unclassified > 0) {
    const unHost = el(doc, "div", {
      cls: "asm-masterlist__empty",
      dataset: { unclassified: String(data.unclassified) },
    });
    showNextStep(unHost, { id: "unclassified_families", primary: false, document: doc });
    body.appendChild(unHost);
  }

  /** @type {"all"|"form"|"formless"|"fix"} */
  let filter = "all";
  /** @type {"all"|"id"|"mep"|"structural"|"other"|"unset"} */
  let kitFilter = "all";
  const activeBidRows = activeBidId
    ? data.rows.filter((r) => String(r?.bid_id || "") === activeBidId)
    : [];
  /** @type {"all"|"active"} */
  let bidScope =
    activeBidId && activeBidRows.length > 0 && activeBidRows.length < data.rows.length
      ? "active"
      : "all";
  const chips = el(doc, "div", { cls: "asm-masterlist__counts" });
  const bidChips = el(doc, "div", { cls: "asm-masterlist__counts" });
  const kitChips = el(doc, "div", { cls: "asm-masterlist__counts" });
  const lensCallout = el(doc, "p", {
    cls: "asm-masterlist__face",
    dataset: { fffLensCallout: "1", fffLens: "all" },
  });
  const tableHost = el(doc, "div");
  const showKit = data.hasKit;

  function paintTable() {
    const lensSpec = getFffLensSpec(filter);
    lensCallout.dataset.fffLens = lensSpec.id;
    lensCallout.textContent = `${lensSpec.actor} (${lensSpec.role}) — ${lensSpec.summary}`;
    tableHost.replaceChildren();
    const rows = data.rows.filter((r) => {
      if (bidScope === "active" && activeBidId) {
        if (String(r?.bid_id || "") !== activeBidId) return false;
      }
      if (filter !== "all" && String(r?.modality || "") !== filter) return false;
      if (showKit && kitFilter !== "all") {
        return kitBucket(r) === kitFilter;
      }
      return true;
    });
    if (!rows.length) {
      tableHost.appendChild(
        el(doc, "p", {
          cls: "asm-masterlist__empty",
          text:
            bidScope === "active" && activeBidId
              ? tr(
                  "No Form · Formless · Fix rows for this bid yet. Switch to All bids, or Request reprocess.",
                )
              : tr("No rows in this filter."),
        }),
      );
      return;
    }
    const table = el(doc, "table", { cls: "asm-masterlist__table" });
    const thead = doc.createElement("thead");
    const hr = doc.createElement("tr");
    const headers = [tr("Modality"), tr("Assembly")];
    if (showKit) headers.push(tr("Kit"));
    headers.push(tr("Provenance"), tr("Bid"), tr("Status"));
    for (const h of headers) {
      hr.appendChild(el(doc, "th", { text: h }));
    }
    thead.appendChild(hr);
    table.appendChild(thead);
    const tbody = doc.createElement("tbody");
    for (const r of rows) {
      const trEl = doc.createElement("tr");
      const mod = el(doc, "td", {
        cls: "asm-masterlist__mod",
        text: modalityLabel(r.modality),
      });
      const tint = modalityColorForRow(r, { patternGreen: _patternGreenNow() });
      if (tint) {
        mod.style.borderLeft = `3px solid ${tint.color}`;
        mod.style.paddingLeft = "6px";
        mod.title = tint.label;
      }
      const label = el(doc, "td", {
        text: String(r.label || r.id || "—"),
      });
      label.title = String(r.id || "");
      const cells = [mod, label];
      if (showKit) {
        const kitCell = el(doc, "td", { text: kitLabel(r.kit, r.kit_note) });
        if (r.kit_note === "out_of_oc") {
          kitCell.title = tr("Foundation / civil stay on site — out of OC, never a kit.");
        } else if (!r.kit && r.kit_note === "unread") {
          kitCell.title = tr("No OC kit read from this row — empty is honest, structural is a claim.");
        }
        cells.push(kitCell);
      }
      const prov = el(doc, "td", {
        text: tr(String(r.provenance_label || r.provenance || "—")),
      });
      const bidCell = el(doc, "td", { text: String(r.bid_id || "—") });
      if (activeBidId && String(r.bid_id || "") === activeBidId) {
        bidCell.style.fontWeight = "700";
        bidCell.style.color = "#f0d78c";
        bidCell.title = tr("This open bid");
      }
      let statusText = String(r.status || "—");
      if (r.modality === "fix" && r.ready === true) statusText = tr("ready");
      if (r.modality === "fix" && r.ready === false) statusText = tr("not ready");
      const status = el(doc, "td", { text: statusText });
      trEl.append(...cells, prov, bidCell, status);
      tbody.appendChild(trEl);
    }
    table.appendChild(tbody);
    tableHost.appendChild(table);
  }

  function syncPressed(hostEl, attr, value) {
    for (const btn of hostEl.querySelectorAll(`button[${attr}]`)) {
      btn.setAttribute(
        "aria-pressed",
        btn.getAttribute(attr) === value ? "true" : "false",
      );
    }
  }

  function setFilter(next) {
    filter = next;
    syncPressed(chips, "data-filter", filter);
    setActiveFffLens(filter, { source: "masterlist", bidId: activeBidId });
    paintTable();
  }

  function setBidScope(next) {
    bidScope = next;
    syncPressed(bidChips, "data-bid-scope", bidScope);
    paintTable();
  }

  function setKitFilter(next) {
    kitFilter = next;
    syncPressed(kitChips, "data-kit-filter", kitFilter);
    paintTable();
  }

  if (activeBidId && data.rows.some((r) => String(r?.bid_id || ""))) {
    for (const [key, label] of [
      ["active", tr("This open bid")],
      ["all", tr("All bids (project net)")],
    ]) {
      const btn = el(doc, "button", {
        cls: "luxon-pill",
        text: label,
        dataset: { bidScope: key },
      });
      btn.type = "button";
      btn.setAttribute("aria-pressed", key === bidScope ? "true" : "false");
      btn.addEventListener("click", () => setBidScope(/** @type {any} */ (key)));
      bidChips.appendChild(btn);
    }
    body.appendChild(bidChips);
  }

  for (const [key, label, count] of [
    ["all", tr("All"), data.total],
    ["form", tr("Form"), form],
    ["formless", tr("Formless"), formless],
    ["fix", tr("Fix"), fix],
  ]) {
    const btn = el(doc, "button", {
      cls: "luxon-pill",
      text: `${label} · ${count}`,
      dataset: { filter: key },
    });
    btn.type = "button";
    btn.setAttribute("aria-pressed", key === "all" ? "true" : "false");
    btn.addEventListener("click", () => setFilter(/** @type {any} */ (key)));
    chips.appendChild(btn);
  }

  body.appendChild(chips);

  if (showKit) {
    const kitCounts = { id: 0, mep: 0, structural: 0, out: 0, unset: 0 };
    for (const r of data.rows) {
      kitCounts[kitBucket(r)] += 1;
    }
    for (const [key, label, count] of [
      ["all", tr("All kits"), data.total],
      ["id", tr("ID"), kitCounts.id],
      ["mep", tr("MEP"), kitCounts.mep],
      ["structural", tr("structural"), kitCounts.structural],
      ["unset", tr("kit unread"), kitCounts.unset],
      ["out", tr("on site — out of OC"), kitCounts.out],
    ]) {
      if (key !== "all" && count === 0) continue;
      const btn = el(doc, "button", {
        cls: "luxon-pill",
        text: `${label} · ${count}`,
        dataset: { kitFilter: key },
      });
      btn.type = "button";
      btn.setAttribute("aria-pressed", key === "all" ? "true" : "false");
      btn.addEventListener("click", () => setKitFilter(/** @type {any} */ (key)));
      kitChips.appendChild(btn);
    }
    kitChips.dataset.kitChips = "1";
    body.appendChild(kitChips);
  }

  if (data.unclassified > 0) {
    body.appendChild(
      el(doc, "p", {
        cls: "asm-masterlist__meta",
        text: tr("{n} library families unclassified (not Form / Formless yet).")
          .replace("{n}", String(data.unclassified)),
      }),
    );
  }

  if (form > 0 && formless === 0) {
    body.appendChild(
      el(doc, "p", {
        cls: "asm-masterlist__meta",
        dataset: { fffToleranceGap: "1" },
        text: FFF_TOLERANCE_GAP_NOTE,
      }),
    );
  }

  body.appendChild(lensCallout);
  body.appendChild(tableHost);
  paintTable();

  const actions = el(doc, "div", { cls: "asm-masterlist__actions" });
  actions.appendChild(
    pathwayButton(tr("Open STEP library →"), { id: "components" }, {
      document: doc,
      quiet: true,
    }),
  );
  actions.appendChild(
    pathwayButton(tr("Open Pattern →"), { id: "loop_monitor" }, {
      document: doc,
      quiet: true,
    }),
  );
  actions.appendChild(
    pathwayButton(tr("Open RCD →"), { id: "rcd" }, {
      document: doc,
      quiet: true,
    }),
  );
  body.appendChild(actions);

  let meta = tr(ASSEMBLY_MASTERLIST_BRIDGE);
  if (data.truncated) {
    meta =
      tr("Showing first {n} of {t} rows.")
        .replace("{n}", String(data.rows.length))
        .replace("{t}", String(data.total)) +
      " " +
      meta;
  }
  if (data.rows.some((r) => r?.kit === "structural")) {
    meta =
      tr("Flag structural: outside Interior DFMA SOS, not an intentional kit.") +
      " " +
      meta;
  }
  if (data.rows.some((r) => r?.kit_note === "out_of_oc")) {
    meta =
      tr("Foundation / civil rows are on site — out of OC, never a kit.") + " " + meta;
  }
  body.appendChild(el(doc, "p", { cls: "asm-masterlist__meta", text: meta }));

  details.appendChild(body);
  host.appendChild(details);
}
