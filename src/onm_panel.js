import { appendPathwayDepth, pathwayButton } from "./pathway_button.js";
import { showNextStep } from "./next_steps/index.js";
import { paintOnmOperatorRoleWait } from "./onm_role_wait.js";
import { bidScopedFetch, isBidMoved, noteOpenBid } from "./bid_scoped_fetch.js";
import { tr } from "./i18n.js";

/** A family whose storage pull or push failed says so (OPERATIONS_CORE rule 4): "" when synced. */
export function notSynced(row) {
  const code = String(row?.not_synced || "").trim();
  return code ? ` · ${tr("not synced ({code})").replace("{code}", code)}` : "";
}
import { loadPartSuggestions, mountYPartSelect } from "./onm_y_parts.js";
import { resolveProjectSlugFromPrefix } from "./project_slug.js";
import { normalizeBidPrefix } from "./bid_prefix.js";
import { bidContext, dfmaState } from "./state/stores.js";
import { isSosPatternGreen } from "./sos_doctrine.js";
import { appendUpstreamSafePathway } from "./sos_upstream_ux.js";
import { mountPatternClimbStrip } from "./pattern_climb_handoff.js";
import { markOnmVisited } from "./day_one_parts_evidence.js";
import { record as recordClimbCheckpoint } from "./climb_evidence.js";
import { fffWipEmptyPathwayHint } from "./platform_fff_wip.js";
import { subscribeBidContext } from "./state/bid_sync.js";
import { markRowRead } from "./row_grammar.js";
import { refreshCatchJoinOn } from "./tuesday_rail_catch_join.js";
import { paintOnmEvidence } from "./onm_evidence_face.js";
import { paintOnmTagLiteracy } from "./onm_tag_literacy.js";
import { openedOnmFamilies } from "./onm_bid_read.js";

const RCD_MARK = "RCD";
const MARK_1 = "\u00b9";
const PREVIEW_PREFIX = "ONM-";
const SEED_BUTTON_LABEL =
  "Use this bid's layout names (Seed from " + RCD_MARK + MARK_1 + " (layouts → X))";
const OPEN_RCD_LABEL = "Open the design-intent layouts (Open RCD →)";
const LAYOUTS_ABSENT =
  "Layout names were not read. (This bid has no layout names in " +
  RCD_MARK +
  MARK_1 +
  ". Seed did not write a matrix.)";

function slugFromPrefix(prefix) {
  return resolveProjectSlugFromPrefix(prefix);
}

function activeKeyPrefix() {
  return normalizeBidPrefix(String(getActivePrefixRef() || "").trim().replace(/\/+$/, ""));
}

/** Set inside mountOnmPanel so helpers can read the active prefix. */
let getActivePrefixRef = () => "";

function _gatewayFetch(path, init = {}) {
  return bidScopedFetch(path, init, activeKeyPrefix, {
    unconfigured: tr("Connect a gateway in Settings first."),
  });
}

function _el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "className") node.className = v;
    else if (k === "textContent") node.textContent = v;
    else if (k.startsWith("on") && typeof v === "function") node.addEventListener(k.slice(2).toLowerCase(), v);
    else if (v != null) node.setAttribute(k, String(v));
  }
  for (const c of children) {
    if (c == null) continue;
    node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
  }
  return node;
}

/**
 * @param {{ panelEl: HTMLElement, toggleBtn?: HTMLElement|null, getActivePrefix?: () => string, hasRole?: (r: string) => boolean }} opts
 */
export function mountOnmPanel({ panelEl, toggleBtn, getActivePrefix, hasRole }) {
  if (!panelEl) return { open() {}, refresh() {} };
  getActivePrefixRef = typeof getActivePrefix === "function" ? getActivePrefix : () => "";

  const state = {
    loading: false,
    error: "",
    disabled: false,
    families: [],
    matrix: null,
    familyId: "",
    projectSlug: "",
    partSuggestions: [],
    pendingYParts: {},
  };

  panelEl.innerHTML = "";
  panelEl.classList.add("luxon-onm-panel");

  const header = _el("div", { className: "luxon-onm-header" }, [
    _el("h4", { textContent: tr("Naming list (ONM)") }),
    _el("p", {
      className: "luxon-onm-sub",
      textContent: tr(
        "Size one family so many sizes share a few STEP files, then bind the path.",
      ),
    }),
  ]);
  const statusEl = _el("div", { className: "luxon-onm-status", role: "status" });
  const body = _el("div", { className: "luxon-onm-body" });
  const actions = _el("div", { className: "luxon-onm-actions" });
  panelEl.append(header);
  paintOnmTagLiteracy(header, null);
  mountPatternClimbStrip(panelEl, { current: "onm" });
  panelEl.append(statusEl, actions, body);

  // Runtime authorship: operator+ (approver/admin satisfy the rank ladder).
  const canAuthor = () => (typeof hasRole === "function" ? hasRole("operator") : false);

  function setStatus(msg, kind = "info") {
    statusEl.textContent = msg || "";
    statusEl.dataset.kind = kind;
  }

  function renderEmpty(reason) {
    body.innerHTML = "";
    paintOnmTagLiteracy(header, null);
    let patternGreen = false;
    try {
      patternGreen = isSosPatternGreen(dfmaState.get()?.sosLadder);
    } catch {
      /* store optional */
    }
    const box = _el("div", { className: "luxon-onm-empty" });
    if (!patternGreen) {
      box.appendChild(
        _el("p", {
          textContent: tr(
            "The naming list waits until a family is owed. Next: finish the pattern in Loop Monitor.",
          ),
        }),
      );
    }
    box.appendChild(
      _el("p", {
        textContent:
          reason ||
          (activeKeyPrefix()
            ? tr(
                "No naming list yet. Seed uses this bid's layout names. Cells stay empty until you fill them.",
              )
            : tr(
                "No naming list yet. Next: open the design-intent pack and approve the layouts, then seed them.",
              )),
      }),
    );
    const path = _el("div", { className: "luxon-onm-pathways" });
    const fffHint = fffWipEmptyPathwayHint();
    const items = patternGreen
      ? [
          ...(fffHint
            ? [{ label: tr(fffHint.label), id: "manufacturing", primary: true, next: true }]
            : []),
          {
            label: tr(OPEN_RCD_LABEL),
            id: "rcd",
            primary: !fffHint,
            next: !fffHint,
          },
          { label: tr("Open Loop Monitor →"), id: "loop_monitor" },
          { label: tr("Open STEP library →"), id: "components", quiet: true },
          { label: tr("Open Vendor Links →"), id: "vendor_links", quiet: true },
          { label: tr("Help — spine of spine →"), id: "help", quiet: true },
        ]
      : [
          {
            label: tr("Do this: Finish Pattern in Loop Monitor →"),
            id: "loop_monitor",
            primary: true,
            next: true,
          },
          ...(fffHint
            ? [{ label: tr(fffHint.label), id: "manufacturing" }]
            : []),
          { label: tr(OPEN_RCD_LABEL), id: "rcd" },
          { label: tr("Open STEP library →"), id: "components", quiet: true },
          { label: tr("Help — spine of spine →"), id: "help", quiet: true },
        ];
    appendPathwayDepth(path, items, { faceCount: 2, moreLabel: tr("More pathways") });
    // Honest mid-ladder when Pattern is not green (no fake ONM authoring CTA).
    appendUpstreamSafePathway(path, {
      panelId: "onm",
      label: tr("Open the naming list →"),
      patternGreen,
      pathwayButton,
    });
    box.appendChild(path);
    body.appendChild(box);
  }

  function renderMatrix(matrix) {
    body.innerHTML = "";
    if (!matrix) {
      renderEmpty();
      return;
    }
    const man = matrix.manifest || {};
    const compoundPath = man.compound_step_rel_path || "";
    const compoundStatus = man.compound_step_status || (compoundPath ? "pending_emit" : "");
    paintOnmTagLiteracy(header, matrix);
    body.appendChild(
      _el("div", { className: "luxon-onm-meta" }, [
        _el("div", {
          textContent: `${man.family_name || matrix.family_id} · ${man.status || "draft"} · bridge=${matrix.bridge_value || "—"}${notSynced(matrix)}`,
        }),
        // Row grammar (A4): seeded axes with no cells are a machine matrix; cells make it a person's.
        markRowRead(
          _el("div", {
            className: "luxon-onm-counts",
            textContent: tr("Axes X") + `: ${matrix.axes_x_count ?? 0} · ` + tr("Axes Y") + `: ${matrix.axes_y_count ?? 0} · ` + tr("Cells") + `: ${matrix.cells_count ?? 0}`,
          }),
          Number(matrix.cells_count) > 0 ? "human" : "machine",
        ),
        _el("div", {
          className: "luxon-onm-compound",
          textContent: compoundPath
            ? `${tr("Compound STEP")}: ${compoundPath} (${compoundStatus || "—"})${
                man.compound_parts_count
                  ? ` · ${tr("parts")} ${man.compound_parts_staged || 0}/${man.compound_parts_count}`
                  : ""
              }`
            : tr("Compound STEP: not bound — fill cells, then Bind path."),
        }),
      ]),
    );

    const table = _el("table", { className: "luxon-onm-grid" });
    const thead = _el("thead");
    const headRow = _el("tr");
    headRow.appendChild(_el("th", { textContent: tr("Tag × Class") }));
    const xs = matrix.axes_x || [];
    const ys = matrix.axes_y || [];
    const cells = matrix.cells || [];
    const cellMap = new Map();
    for (const c of cells) {
      cellMap.set(`${c.class_id}||${c.tag_id}`, c);
    }
    for (const x of xs) {
      headRow.appendChild(_el("th", { textContent: x.label || x.class_id }));
    }
    thead.appendChild(headRow);
    table.appendChild(thead);
    const tbody = _el("tbody");
    if (!xs.length || !ys.length) {
      tbody.appendChild(
        _el("tr", {}, [
          _el("td", {
            colSpan: String(Math.max(1, xs.length + 1)),
            textContent: tr("Axes incomplete — add X classes and Y tags, then fill cells."),
          }),
        ]),
      );
    } else {
      for (const y of ys) {
        const trRow = _el("tr");
        const yEff = {
          ...y,
          part_type_id: state.pendingYParts[y.tag_id] ?? y.part_type_id,
        };
        const th = _el("th");
        mountYPartSelect({
          th,
          yRow: yEff,
          suggestions: state.partSuggestions,
          canAuthor: canAuthor(),
          onPick: (tagId, partTypeId) => {
            state.pendingYParts[tagId] = partTypeId;
          },
        });
        trRow.appendChild(th);
        for (const x of xs) {
          const c = cellMap.get(`${x.class_id}||${y.tag_id}`) || {};
          const td = _el("td");
          if (canAuthor()) {
            const sizeIn = _el("input", {
              type: "text",
              className: "luxon-onm-cell-input",
              "data-class": x.class_id,
              "data-tag": y.tag_id,
              "data-field": "size_note",
              value: c.size_note || "",
              placeholder: tr("size"),
            });
            const countIn = _el("input", {
              type: "text",
              className: "luxon-onm-cell-input",
              "data-class": x.class_id,
              "data-tag": y.tag_id,
              "data-field": "count",
              value: c.count || "",
              placeholder: tr("qty"),
            });
            const finIn = _el("input", {
              type: "text",
              className: "luxon-onm-cell-input",
              "data-class": x.class_id,
              "data-tag": y.tag_id,
              "data-field": "finish_note",
              value: c.finish_note || "",
              placeholder: tr("finish"),
            });
            td.append(sizeIn, countIn, finIn);
          } else {
            const bits = [c.size_note, c.count, c.finish_note].filter(Boolean).join(" · ");
            td.textContent = bits || "—";
          }
          trRow.appendChild(td);
        }
        tbody.appendChild(trRow);
      }
    }
    table.appendChild(tbody);
    body.appendChild(table);

    if (canAuthor() && xs.length && ys.length) {
      body.appendChild(
        _el("button", {
          type: "button",
          textContent: tr("Save cells"),
          onClick: () => saveCellsFromDom(matrix),
        }),
      );
      body.appendChild(
        _el("button", {
          type: "button",
          textContent: tr("Save Y part links"),
          onClick: () => saveYParts(matrix),
        }),
      );
      if ((matrix.cells_count || 0) > 0 || (matrix.cells || []).length > 0) {
        body.appendChild(
          _el("button", {
            type: "button",
            textContent: tr("Bind compound STEP path"),
            onClick: () => bindCompound(matrix),
          }),
        );
      }
    }

    if (!(matrix.cells_count > 0)) {
      body.appendChild(
        _el("p", {
          className: "luxon-onm-honest",
          textContent: tr(
            "Cells stay empty until you enter size, count, and finish. Next: fill them, then bind the path.",
          ),
        }),
      );
    }

    const recon = _el("div", { className: "luxon-onm-recon" });
    recon.appendChild(
      _el("p", {
        textContent: tr(
          "Parts: link a part type on each row after publish writes part rows. Finish and texture sit in the cells. Vendors link products after that.",
        ),
      }),
    );
    if (compoundStatus === "pending_emit" || (!compoundStatus && compoundPath)) {
      recon.appendChild(
        _el("p", {
          className: "luxon-onm-honest",
          textContent: tr(
            "The compound path is reserved. Next: link parts, then Bind again.",
          ),
        }),
      );
    }
    if (compoundStatus === "bound" || compoundStatus === "bound_ref") {
      const previewGid =
        man.compound_preview_global_id ||
        (matrix.family_id ? PREVIEW_PREFIX + matrix.family_id : "");
      const staged = Number(man.compound_parts_staged || 0);
      const counted = Number(man.compound_parts_count || 0);
      const refOnly = compoundStatus === "bound_ref" && counted > 0 && staged < counted;
      recon.appendChild(
        _el("p", {
          className: "luxon-onm-honest",
          textContent: refOnly
            ? tr(
                "The compound file is only a reference. Part STEP files stay in storage. Next: open Versions, then the STEP library.",
              )
            : tr(
                "The compound file is bound. Next: open the STEP library, or preview it here.",
              ),
        }),
      );
      if (refOnly) {
        const bindPath = _el("div", { className: "luxon-onm-pathways" });
        bindPath.appendChild(
          pathwayButton("Open Versions →", { id: "versions" }, { primary: true }),
        );
        bindPath.appendChild(pathwayButton("Open STEP library →", { id: "components" }));
        recon.appendChild(bindPath);
      } else {
        body.appendChild(
          _el("button", {
            type: "button",
            textContent: tr("Preview family STEP in canvas"),
            onClick: () => previewFamilyStep(previewGid),
          }),
        );
      }
      body.appendChild(
        _el("button", {
          type: "button",
          textContent: tr("Open family STEP (library) →"),
          onClick: () => {
            // Keep panel id inline (not `id: "...",` on its own line) so the
            // ui_surface_budget scraper does not double-count `components`.
            try {
              window.eventBus?.publish?.("request:open_panel", { id: "components", source: "onm_panel" });
            } catch {
              /* best-effort */
            }
          },
        }),
      );
    }
    const path = _el("div", { className: "luxon-onm-pathways" });
    path.appendChild(
      pathwayButton(tr("Open the design-intent pack →"), { id: "rcd" }, { next: true, primary: true }),
    );
    path.appendChild(pathwayButton("Open STEP library →", { id: "components" }));
    path.appendChild(pathwayButton("Open Decision Space →", { id: "decision_space" }));
    path.appendChild(pathwayButton("Open Vendor Links →", { id: "vendor_links" }));
    recon.appendChild(path);
    body.appendChild(recon);
  }

  function renderFamilyList() {
    if (!state.families.length) {
      renderEmpty();
      return;
    }
    body.innerHTML = "";
    const ul = _el("ul", { className: "luxon-onm-families" });
    for (const f of state.families) {
      const li = _el("li");
      const btn = _el("button", {
        type: "button",
        className: "luxon-onm-family-btn",
        textContent: `${f.family_name || f.family_id} · ${f.bridge_value || "—"} · cells ${f.cells_count ?? 0}${notSynced(f)}`,
        onClick: () => {
          state.familyId = f.family_id;
          loadFamily(f.family_id);
        },
      });
      li.appendChild(btn);
      ul.appendChild(li);
    }
    body.appendChild(ul);
  }

  function renderActions() {
    actions.innerHTML = "";
    const refreshBtn = _el("button", {
      type: "button",
      textContent: tr("Refresh"),
      onClick: () => refresh(),
    });
    actions.appendChild(refreshBtn);
    if (canAuthor()) {
      const fromRcdBtn = _el("button", {
        type: "button",
        textContent: tr(SEED_BUTTON_LABEL),
        onClick: () => seedFromRcd(),
      });
      actions.appendChild(fromRcdBtn);
    } else {
      actions.appendChild(
        _el("span", {
          className: "luxon-onm-role-hint",
          textContent: tr("An operator has to fill this list. Next: ask an admin for operator access."),
        }),
      );
    }
  }

  let listGen = 0;
  async function loadList() {
    const gen = ++listGen;
    const prefix = activeKeyPrefix();
    const slug = slugFromPrefix(prefix);
    state.projectSlug = slug;
    if (!slug || !prefix) {
      setStatus(tr("Open a bid first — no bid is open."), "warn");
      renderEmpty(tr("No bid open — open Versions / a bid first."));
      return;
    }
    const r = await _gatewayFetch(
      `/v1/onm?${new URLSearchParams({ project: slug, key_prefix: prefix })}`,
    );
    if (gen !== listGen) return;
    if (r.status === 404) {
      state.disabled = true;
      setStatus(tr("The naming list is turned off for this site. Ask your admin to turn it on."), "warn");
      renderEmpty(tr("The naming list is off on this site. Next: ask ops to turn it on."));
      return;
    }
    if (!r.ok) {
      throw new Error(`HTTP ${r.status}`);
    }
    const data = await r.json();
    const opened = openedOnmFamilies(data, prefix);
    if (!opened || gen !== listGen) return;
    state.disabled = false;
    state.families = opened.families;
    state.reuse = opened.reuse;
    const evidenceLine = opened.evidence?.line || "";
    setStatus(
      state.families.length
        ? tr("Naming list loaded.")
        : evidenceLine || tr("No naming list yet. Next: seed a draft."),
      "info",
    );
    if (state.familyId && state.families.some((f) => f.family_id === state.familyId)) {
      await loadFamily(state.familyId);
    } else if (state.families.length === 1) {
      state.familyId = state.families[0].family_id;
      await loadFamily(state.familyId);
    } else {
      state.familyId = "";
      state.matrix = null;
      renderFamilyList();
    }
    if (gen !== listGen) return;
    paintOnmEvidence(body, opened.evidence, state.reuse);
  }

  async function loadFamily(familyId) {
    const slug = state.projectSlug;
    const prefix = activeKeyPrefix();
    const qs = new URLSearchParams({ project: slug });
    if (prefix) qs.set("key_prefix", prefix);
    const r = await _gatewayFetch(`/v1/onm/${encodeURIComponent(familyId)}?${qs}`);
    if (r.status === 404) {
      setStatus(tr("The naming list is off, or this family is missing."), "warn");
      renderEmpty();
      return;
    }
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const data = await r.json();
    state.matrix = data.present ? data.matrix : null;
    state.pendingYParts = {};
    try {
      state.partSuggestions = await loadPartSuggestions(_gatewayFetch, prefix);
    } catch {
      state.partSuggestions = [];
    }
    if (!state.matrix) {
      renderEmpty(tr("Family not found — seed a draft or pick another family."));
      return;
    }
    setStatus(tr("Naming list loaded for this family."), "info");
    renderMatrix(state.matrix);
  }

  async function seedFromRcd() {
    const slug = state.projectSlug || slugFromPrefix(getActivePrefix?.() || "");
    if (!slug) {
      showNextStep(statusEl, { message: tr("Open a bid first — no bid is open."), id: "open_bid_first" });
      statusEl.dataset.kind = "warn";
      return;
    }
    setStatus(tr("Reading this bid's layout names…"), "info");
    const prefix = activeKeyPrefix();
    const r = await _gatewayFetch("/v1/onm/seed-from-rcd", {
      method: "POST",
      body: JSON.stringify({ project_slug: slug, ...(prefix ? { key_prefix: prefix } : {}) }),
    });
    if (r.status === 401 || r.status === 403) {
      paintOnmOperatorRoleWait(statusEl);
      return;
    }
    if (r.status === 404) {
      state.disabled = true;
      setStatus(tr("The naming list is off on this site. Next: ask ops to turn it on."), "warn");
      renderEmpty(tr("The naming list is off on this site. Next: ask ops to turn it on."));
      return;
    }
    if (!r.ok) {
      const t = await r.text().catch(() => "");
      setStatus(`${tr("Seed failed.")} ${t.slice(0, 120)}`, "error");
      return;
    }
    const data = await r.json();
    if (data.ideation_source === "bid_layouts_absent" || data.wrote === false) {
      state.matrix = null;
      await refresh();
      // refresh paints the extraction line. That line is not a matrix.
      setStatus(
        tr(LAYOUTS_ABSENT),
        "warn",
      );
      return;
    }
    state.familyId = data.matrix?.family_id || "MF-FROM-RCD";
    state.matrix = data.matrix;
    const src = data.ideation_source || "";
    setStatus(
      data.from_rcd
        ? `${tr("Naming list filled from this bid's layout names.")} (${src})`
        : `${tr("Layout names were missing, so empty columns were used.")} (${src})`,
      data.from_rcd ? "info" : "warn",
    );
    await refresh();
  }

  async function saveYParts(matrix) {
    const slug = state.projectSlug;
    const familyId = matrix.family_id || state.familyId;
    if (!slug || !familyId) return;
    const axesY = (matrix.axes_y || []).map((y) => ({
      ...y,
      part_type_id: state.pendingYParts[y.tag_id] ?? y.part_type_id ?? "",
    }));
    setStatus(tr("Saving Y part links…"), "info");
    const r = await _gatewayFetch("/v1/onm/ingest", {
      method: "POST",
      body: JSON.stringify({
        project_slug: slug,
        family_id: familyId,
        manifest: matrix.manifest || {},
        axes_x: matrix.axes_x || [],
        axes_y: axesY,
        cells: matrix.cells || [],
      }),
    });
    if (r.status === 401 || r.status === 403) {
      paintOnmOperatorRoleWait(statusEl);
      return;
    }
    if (!r.ok) {
      const t = await r.text().catch(() => "");
      setStatus(`${tr("Couldn't save. Check your connection and try again.")} ${t.slice(0, 120)}`, "error");
      // §28 R1 — a refused save reports itself to the failure feed.
      void import("./viewer_failures.js").then((m) =>
        m.reportViewerFailure({ surface: "save", reason: "Couldn't save", http: r.status }),
      ).catch(() => {});
      return;
    }
    state.matrix = (await r.json()).matrix;
    state.pendingYParts = {};
    setStatus(tr("Y part links saved."), "info");
    renderMatrix(state.matrix);
  }

  async function previewFamilyStep(previewGid) {
    const gid = String(previewGid || "").trim();
    if (!gid) {
      setStatus(tr("No preview key yet — bind compound STEP first."), "warn");
      return;
    }
    const ctrl = typeof window !== "undefined" ? window.luxonStepPreview : null;
    if (!ctrl || typeof ctrl.previewByGlobalId !== "function") {
      setStatus(
        tr("Canvas STEP preview not ready — open a published bid, then retry after glTF convert."),
        "warn",
      );
      return;
    }
    setStatus(tr("Loading family STEP preview…"), "info");
    try {
      const result = await ctrl.previewByGlobalId(gid);
      const status = String(result?.status || "").toLowerCase();
      if (status === "loaded") {
        setStatus(`${tr("Family STEP preview loaded.")} (${gid})`, "info");
        return;
      }
      setStatus(
        tr(
          "Preview is missing for this family. Next: open the STEP library.",
        ),
        "warn",
      );
    } catch {
      setStatus(
        tr(
          "Preview is missing for this family. Next: open the STEP library.",
        ),
        "warn",
      );
    }
  }

  async function bindCompound(matrix) {
    const slug = state.projectSlug;
    const familyId = matrix.family_id || state.familyId;
    if (!slug || !familyId) return;
    // Auto-save dirty DOM cells / Y links so Bind does not 400 on unsaved edits.
    const dirtyCells = body.querySelectorAll(".luxon-onm-cell-input").length > 0;
    const dirtyY = Object.keys(state.pendingYParts || {}).length > 0;
    if (dirtyCells || dirtyY || !(matrix.cells || []).length) {
      await saveCellsFromDom(matrix);
      matrix = state.matrix || matrix;
      if (!(matrix.cells || []).length && !(matrix.cells_count > 0)) {
        setStatus(
          tr("Bind failed. Next: save size, count, and finish, then Bind again."),
          "error",
        );
        return;
      }
    }
    setStatus(tr("Binding compound STEP path…"), "info");
    const r = await _gatewayFetch("/v1/onm/bind-compound", {
      method: "POST",
      body: JSON.stringify({
        project_slug: slug,
        family_id: familyId,
        key_prefix: activeKeyPrefix(),
      }),
    });
    if (r.status === 401 || r.status === 403) {
      paintOnmOperatorRoleWait(statusEl);
      return;
    }
    if (!r.ok) {
      const t = await r.text().catch(() => "");
      const detail = t.toLowerCase();
      if (detail.includes("cells_empty")) {
        setStatus(
          tr("Bind failed. Next: save size, count, and finish, then Bind again."),
          "error",
        );
      } else if (detail.includes("onm_family_not_found")) {
        setStatus(tr("Bind failed. Next: seed a naming list from this bid's layout names."), "error");
      } else {
        setStatus(`${tr("Bind failed.")} ${t.slice(0, 160)}`, "error");
      }
      return;
    }
    const data = await r.json();
    state.matrix = data.matrix;
    const st = String(data.compound_step_status || "");
    if (st === "bound" || st === "bound_ref") {
      try {
        recordClimbCheckpoint("onm", bidContext.get?.() || null);
      } catch {
        /* witness is best-effort */
      }
    }
    const rcd2 = data.rcd2_seed || {};
    let msg = `${tr("Compound STEP path bound.")} ${st} — ${data.compound_step_rel_path || ""}`;
    if (st === "pending_emit" || st === "bound_ref") {
      msg = `${tr("Compound STEP path bound.")} ${st} — ${tr(
        "Publish the bid so STEP→glTF and preview aliases land, or open STEP library for part STEPs.",
      )}`;
    }
    if (rcd2.ok === false && rcd2.error) {
      msg += ` · ${tr("Site-row seed failed")}: ${String(rcd2.error).slice(0, 80)}`;
    } else if (rcd2.ok) {
      msg += ` · ${tr("Site rows are ready. Next: open the design-intent pack.")}`;
    }
    setStatus(msg, st === "bound" && rcd2.ok !== false ? "info" : "warn");
    // Field audit: "open RCD" was text-only on the success line — the
    // operator had to find RCD themselves. Carry the click.
    if (rcd2.ok) {
      statusEl.appendChild(
        pathwayButton(tr("Open the site rows →"), { id: "rcd" }, { next: true }),
      );
    }
    renderMatrix(state.matrix);
  }

  async function saveCellsFromDom(matrix) {
    const slug = state.projectSlug;
    const familyId = matrix.family_id || state.familyId;
    if (!slug || !familyId) return;
    const inputs = body.querySelectorAll(".luxon-onm-cell-input");
    const byKey = new Map();
    for (const inp of inputs) {
      const cid = inp.getAttribute("data-class") || "";
      const tid = inp.getAttribute("data-tag") || "";
      const field = inp.getAttribute("data-field") || "";
      const key = `${cid}||${tid}`;
      if (!byKey.has(key)) {
        byKey.set(key, { class_id: cid, tag_id: tid, size_note: "", count: "", finish_note: "" });
      }
      byKey.get(key)[field] = String(inp.value || "").trim();
    }
    const cells = [...byKey.values()].filter(
      (c) => c.size_note || c.count || c.finish_note,
    );
    const axesY = (matrix.axes_y || []).map((y) => ({
      ...y,
      part_type_id: state.pendingYParts[y.tag_id] ?? y.part_type_id ?? "",
    }));
    setStatus(tr("Saving cells…"), "info");
    const r = await _gatewayFetch("/v1/onm/ingest", {
      method: "POST",
      body: JSON.stringify({
        project_slug: slug,
        family_id: familyId,
        manifest: matrix.manifest || {},
        axes_x: matrix.axes_x || [],
        axes_y: axesY,
        cells,
      }),
    });
    if (r.status === 401 || r.status === 403) {
      paintOnmOperatorRoleWait(statusEl);
      return;
    }
    if (!r.ok) {
      const t = await r.text().catch(() => "");
      setStatus(`${tr("Couldn't save. Check your connection and try again.")} ${t.slice(0, 120)}`, "error");
      // §28 R1 — a refused save reports itself to the failure feed.
      void import("./viewer_failures.js").then((m) =>
        m.reportViewerFailure({ surface: "save", reason: "Couldn't save", http: r.status }),
      ).catch(() => {});
      return;
    }
    state.matrix = (await r.json()).matrix;
    setStatus(tr("Cells saved."), "info");
    renderMatrix(state.matrix);
  }

  async function refreshCatch() {
    return refreshCatchJoinOn(statusEl.parentElement || panelEl, activeKeyPrefix(), {
      id: "luxon-onm-catch-join",
      role: "onm-catch-join",
    });
  }

  async function refresh() {
    noteOpenBid(activeKeyPrefix);
    state.loading = true;
    renderActions();
    try {
      await loadList();
    } catch (e) {
      if (isBidMoved(e)) return;
      const msg = e?.message || String(e);
      setStatus(msg, "error");
      if (e?.code === "no_gateway") {
        renderEmpty(tr("Connect a gateway in Settings first."));
      } else {
        renderEmpty(msg);
      }
    } finally {
      state.loading = false;
      await refreshCatch();
    }
  }

  const noteOnmVisit = () => {
    try {
      markOnmVisited(bidContext.get?.() || null);
    } catch {
      /* store optional */
    }
  };

  function open() {
    panelEl.classList.add("visible");
    noteOnmVisit();
    refresh();
  }

  toggleBtn?.addEventListener("click", () => {
    const showing = panelEl.classList.toggle("visible");
    if (showing) {
      noteOnmVisit();
      refresh();
    }
  });

  renderActions();
  renderEmpty();
  void refreshCatch();

  subscribeBidContext({
    isVisible: () => panelEl.classList.contains("visible"),
    refresh,
    also: ["ingest:row_added", "decision:row_added"],
  });

  return { open, refresh };
}
