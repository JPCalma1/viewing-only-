/**
 * Box A — STEP fabricator Parameter Box (C1).
 *
 * Mount contract::
 *
 *   export function buildParameterBox({ gatewayConfig, currentBid })
 *   → { id, title, mount(host) }
 *
 * ``host`` is the Opus viewer shell ``ShellHost`` (``notify(level, msg, meta)``).
 */
import { hostCurrentBid } from "./bid_prefix.js";
import { publish } from "./event_bus.js";
import { resolveProjectBidFromPrefix } from "./project_slug.js";
import { pathwayButton } from "./pathway_button.js";
import { keyForRetryableWrite, settleRetryableWrite } from "./idempotency_header.js";

const TOLERANCE_CLASSES = ["IT5", "IT6", "IT7", "IT8", "IT9"];
const GEOMETRIC_POLICIES = [
  { value: "per_global_id", label: "Per GlobalId" },
  { value: "per_package", label: "Per package" },
];
const HANDOFF_HINTS = ["recommended", "optional", "waived", "forbidden"];

/**
 * Why is the parameter form locked? Returns a plain-language reason or "" when
 * the form is editable. UAT finding: "some fields are disabled without
 * explanation … unclear what condition is required before they become usable."
 * Pure + exported so the *same* sentence drives both the disabled button's
 * tooltip and the inline read-only note — a control is never dead-quiet.
 *
 * @param {{ hasBid?: boolean, canWrite?: boolean }} [state]
 * @returns {string}
 */
export function paramLockReason({ hasBid, canWrite } = {}) {
  if (!hasBid) return "Open a project and bid first to edit these parameters.";
  if (!canWrite) {
    return "Read-only — an operator role on this project is required to edit. Ask your admin.";
  }
  return "";
}

/** Toast pathway for a failed load/save — 403/role → Help; else Chat settings (IT token). */
export function paramErrorAction(err) {
  const msg = String((err && err.message) || err || "");
  if (/403|role required|operator role/i.test(msg)) {
    return { type: "open-panel", panel: "help", label: "Open Help" };
  }
  return { type: "open-panel", panel: "chat", label: "Open Chat settings" };
}

function el(tag, opts = {}, children = []) {
  const node = document.createElement(tag);
  if (opts.text != null) node.textContent = opts.text;
  if (opts.cls) node.className = opts.cls;
  if (opts.title) node.title = opts.title;
  if (opts.type) node.type = opts.type;
  if (opts.value != null) node.value = opts.value;
  if (opts.placeholder) node.placeholder = opts.placeholder;
  if (opts.disabled) node.disabled = true;
  if (opts.attrs) {
    for (const [k, v] of Object.entries(opts.attrs)) node.setAttribute(k, v);
  }
  for (const c of children) {
    if (c == null) continue;
    node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
  }
  return node;
}

export function projectAndBidForParameters(currentBid) {
  const project = String(currentBid?.project || "").trim();
  const bid = String(currentBid?.bid || "").trim();
  if (project && bid) return { project, bid };
  const prefix = String(currentBid?.keyPrefix || currentBid?.key_prefix || "").trim();
  return resolveProjectBidFromPrefix(prefix);
}

let _gwFn;
async function _gw(path, init = {}, getOpenBid = "") {
  const fn = _gwFn || (_gwFn = (await import("./gateway/client.js")).gatewayFetch);
  return fn(path, init, { getOpenBid, panel: "parameter_box" });
}

async function _fetchMe() {
  const r = await _gw("/v1/me");
  if (!r.ok) return null;
  return r.json();
}

function _roleRank(role) {
  const ranks = { viewer: 1, operator: 2, approver: 3, admin: 4 };
  return ranks[String(role || "").toLowerCase()] || 0;
}

function _canWrite(me, project) {
  if (!me) return false;
  for (const role of me.roles_global || []) {
    if (_roleRank(role) >= _roleRank("operator")) return true;
  }
  for (const entry of me.project_access || []) {
    if (entry.project_slug !== project) continue;
    for (const role of entry.roles || []) {
      if (_roleRank(role) >= _roleRank("operator")) return true;
    }
  }
  return false;
}

async function _loadParameters(project, bid) {
  const r = await _gw(
    `/v1/projects/${encodeURIComponent(project)}/bids/${encodeURIComponent(bid)}/parameters/step`,
  );
  if (!r.ok) {
    const detail = await r.text().catch(() => "");
    throw new Error(`HTTP ${r.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`);
  }
  return r.json();
}

async function _saveParameters(project, bid, payload) {
  const fp = `param-step:${project}/${bid}:${JSON.stringify(payload)}`;
  const r = await _gw(
    `/v1/projects/${encodeURIComponent(project)}/bids/${encodeURIComponent(bid)}/parameters/step`,
    {
      method: "POST",
      body: JSON.stringify(payload),
      headers: { "Idempotency-Key": keyForRetryableWrite(fp, `param-step:${project}/${bid}`) },
    },
  );
  settleRetryableWrite(fp, r.status);
  if (!r.ok) {
    const detail = await r.text().catch(() => "");
    throw new Error(`HTTP ${r.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`);
  }
  return r.json();
}

function _newScopeRow(scope = "", hint = "recommended") {
  const row = el("div", { cls: "param-box-scope-row" });
  row.appendChild(
    el("input", {
      type: "text",
      cls: "param-box-scope-input",
      placeholder: "scope id",
      value: scope,
    }),
  );
  const select = el("select", { cls: "param-box-scope-hint" });
  for (const hintValue of HANDOFF_HINTS) {
    select.appendChild(el("option", { text: hintValue, value: hintValue }));
  }
  select.value = hint;
  row.appendChild(select);
  row.appendChild(
    el("button", { type: "button", cls: "param-box-scope-remove", text: "×", title: "Remove scope row" }),
  );
  return row;
}

function _collectScopeHints(container) {
  const hints = {};
  for (const row of container.querySelectorAll(".param-box-scope-row")) {
    const scope = row.querySelector(".param-box-scope-input")?.value?.trim();
    const hint = row.querySelector(".param-box-scope-hint")?.value?.trim();
    if (scope && hint) hints[scope] = hint;
  }
  return hints;
}

function _applyScopeHints(container, hints) {
  container.innerHTML = "";
  const entries = Object.entries(hints || {});
  if (!entries.length) {
    container.appendChild(_newScopeRow());
    return;
  }
  for (const [scope, hint] of entries) {
    container.appendChild(_newScopeRow(scope, hint));
  }
}

function _parseCustomJson(raw) {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return {};
  const parsed = JSON.parse(trimmed);
  if (parsed == null) return {};
  if (typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("custom JSON must be an object");
  }
  return parsed;
}

function _renderForm(root, state) {
  root.innerHTML = "";
  const body = el("div", { cls: "param-box-body" });
  root.appendChild(body);
  body.appendChild(
    el("div", { cls: "param-box-summary", text: state.statusText || "STEP fabricator requirements" }),
  );

  // Self-explaining lock state (UAT): when the form is read-only, say *why* in
  // plain language right under the status, and reuse the same sentence on the
  // disabled buttons' tooltips below. Suppressed while loading / mid-save /
  // after a load error, where the status line already carries the message.
  const lockReason =
    state.loading || state.saving || state.errored
      ? ""
      : paramLockReason({ hasBid: state.hasBid, canWrite: state.canWrite });
  if (lockReason) {
    const note = el("div", { cls: "param-box-lock-note" });
    note.appendChild(document.createTextNode(`${lockReason} `));
    note.appendChild(
      state.hasBid
        ? pathwayButton("Open Help →", { id: "help" })
        : pathwayButton("Open Versions →", { id: "versions" }),
    );
    note.setAttribute(
      "style",
      "margin:2px 0 8px;font-size:var(--lux-fs-xs, 0.8rem);line-height:1.4;color:var(--lux-check-fg,#f6c177)",
    );
    body.appendChild(note);
  }

  const materialInput = el("input", {
    type: "text",
    cls: "param-box-input",
    placeholder: "e.g. S355",
    value: state.material || "",
  });
  body.appendChild(el("label", { cls: "param-box-field" }, [
    el("span", { text: "Material (grade, e.g. S355)" }),
    materialInput,
  ]));

  const toleranceSelect = el("select", { cls: "param-box-input" });
  toleranceSelect.appendChild(el("option", { text: "—", value: "" }));
  for (const tc of TOLERANCE_CLASSES) {
    toleranceSelect.appendChild(el("option", { text: tc, value: tc }));
  }
  toleranceSelect.value = state.tolerance_class || "";
  body.appendChild(
    el("label", { cls: "param-box-field" }, [el("span", { text: "Tolerance class" }), toleranceSelect]),
  );

  const finishInput = el("input", {
    type: "number",
    cls: "param-box-input",
    attrs: { min: "0", step: "0.1" },
    placeholder: "Ra μm",
    value: state.surface_finish_ra_um ?? "",
  });
  body.appendChild(
    el("label", { cls: "param-box-field" }, [el("span", { text: "Surface finish (Ra μm)" }), finishInput]),
  );

  const policySelect = el("select", { cls: "param-box-input" });
  policySelect.appendChild(el("option", { text: "—", value: "" }));
  for (const policy of GEOMETRIC_POLICIES) {
    policySelect.appendChild(el("option", { text: policy.label, value: policy.value }));
  }
  policySelect.value = state.geometric_reference_policy || "";
  body.appendChild(
    el("label", { cls: "param-box-field" }, [
      el("span", { text: "Geometric reference policy" }),
      policySelect,
    ]),
  );

  const scopeWrap = el("div", { cls: "param-box-scope-wrap" });
  scopeWrap.appendChild(el("div", { cls: "param-box-field-label", text: "STEP handoff override hints" }));
  const scopeList = el("div", { cls: "param-box-scope-list" });
  _applyScopeHints(scopeList, state.step_handoff_decision_hints);
  scopeWrap.appendChild(scopeList);
  const addScopeBtn = el("button", {
    type: "button",
    cls: "param-box-add-scope",
    text: "+ Add scope hint",
    disabled: !state.canWrite,
  });
  if (addScopeBtn.disabled && lockReason) addScopeBtn.title = lockReason;
  scopeWrap.appendChild(addScopeBtn);
  body.appendChild(scopeWrap);

  const customArea = el("textarea", {
    cls: "param-box-custom",
    placeholder: '{ "note": "optional free-form keys" }',
    value: state.customJson || "{}",
  });
  body.appendChild(el("label", { cls: "param-box-field" }, [el("span", { text: "Custom JSON" }), customArea]));

  const actions = el("div", { cls: "param-box-actions" });
  const saveBtn = el("button", {
    type: "button",
    cls: "param-box-save",
    text: state.saving ? "Saving…" : "Save parameters",
    disabled: !state.canWrite || state.saving,
  });
  if (saveBtn.disabled && lockReason) saveBtn.title = lockReason;
  actions.appendChild(saveBtn);
  root.appendChild(actions);

  addScopeBtn.addEventListener("click", () => {
    scopeList.appendChild(_newScopeRow());
  });
  scopeList.addEventListener("click", (event) => {
    const btn = event.target.closest(".param-box-scope-remove");
    if (!btn) return;
    const row = btn.closest(".param-box-scope-row");
    if (row) row.remove();
    if (!scopeList.querySelector(".param-box-scope-row")) {
      scopeList.appendChild(_newScopeRow());
    }
  });

  return {
    materialInput,
    toleranceSelect,
    finishInput,
    policySelect,
    scopeList,
    customArea,
    saveBtn,
    summaryEl: root.querySelector(".param-box-summary"),
  };
}

/**
 * Boxes A–G sprint mount contract (charter §"Opus O"):
 *
 *   import { mountParameterBox } from "./parameter_box.js";
 *   mountParameterBox(rootEl, { fetchSceneContext, eventBus, host });
 *
 * Thin wrapper around the existing `buildParameterBox(...)` panelSpec —
 * no behavioural change. `host.notify` is forwarded; the open bid
 * (when present) feeds the underlying STEP-parameter fetch.
 *
 * @param {HTMLElement} rootEl
 * @param {{ fetchSceneContext?: Function, eventBus?: object, host?: { notify?: Function, currentBid?: object } }} [opts]
 * @returns {{ id: string, title: string }}
 */
export function mountParameterBox(rootEl, opts = {}) {
  const host = opts.host || {};
  const spec = buildParameterBox({
    gatewayConfig: host.gatewayConfig,
    currentBid: hostCurrentBid(host) || {},
  });
  const mountResult = spec.mount({
    el: rootEl,
    notify:
      typeof host.notify === "function"
        ? host.notify.bind(host)
        : (_level, _msg) => {},
  });
  let unsubBid = () => {};
  if (opts.eventBus?.subscribe && mountResult?.refresh) {
    unsubBid = opts.eventBus.subscribe("bid:context_changed", () => {
      void mountResult.refresh();
    });
  }
  const baseDispose = mountResult?.dispose || (() => {});
  return {
    id: spec.id,
    title: spec.title,
    dispose() {
      unsubBid();
      baseDispose();
    },
  };
}

/**
 * @param {{ gatewayConfig?: object, currentBid?: { project?: string, bid?: string, keyPrefix?: string } }} opts
 * @returns {{ id: string, title: string, mount: (host: { notify?: Function, el?: HTMLElement }) => (() => void) | void }}
 */
export function buildParameterBox({ gatewayConfig: _gatewayConfig, currentBid } = {}) {
  return {
    id: "param-box",
    title: "Parameters",
    mount(host) {
      const shell = host || {};
      const notify =
        typeof shell.notify === "function"
          ? shell.notify.bind(shell)
          : (_level, _msg) => {};
      const mountEl = shell.el || shell;
      if (!mountEl || typeof mountEl.appendChild !== "function") {
        return () => {};
      }

      mountEl.innerHTML = "";
      const panel = el("div", { cls: "param-box-panel" });
      mountEl.appendChild(panel);

      let controls = null;
      let canWrite = false;
      let loadedVersion = 0;

      const render = (state) => {
        controls = _renderForm(panel, { ...state, canWrite });
      };

      render({ statusText: "Loading parameters…", canWrite: false, saving: false, loading: true });

      const refresh = async () => {
        const { project, bid } = projectAndBidForParameters(currentBid);
        if (!project || !bid) {
          render({
            statusText: "Select a project and bid to edit STEP parameters.",
            canWrite: false,
            saving: false,
            hasBid: false,
          });
          return;
        }
        try {
          const [me, body] = await Promise.all([_fetchMe(), _loadParameters(project, bid)]);
          canWrite = _canWrite(me, project);
          loadedVersion = Number(body.version || 0);
          const params = body.parameters || {};
          render({
            statusText:
              loadedVersion > 0
                ? `Saved v${loadedVersion}${body.updated_by ? ` by ${body.updated_by}` : ""}`
                : "No saved parameters yet",
            material: params.material || "",
            tolerance_class: params.tolerance_class || "",
            surface_finish_ra_um: params.surface_finish_ra_um ?? "",
            geometric_reference_policy: params.geometric_reference_policy || "",
            step_handoff_decision_hints: params.step_handoff_decision_hints || {},
            customJson: JSON.stringify(params.custom || {}, null, 2),
            canWrite,
            saving: false,
            hasBid: true,
          });
        } catch (err) {
          render({
            statusText: `Load failed: ${err.message || err}`,
            canWrite: false,
            saving: false,
            hasBid: true,
            errored: true,
          });
          notify("error", `Parameter load failed: ${err.message || err}`, {
            dfmaAction: paramErrorAction(err),
          });
        }
      };

      panel.addEventListener("click", async (event) => {
        if (!event.target.closest(".param-box-save")) return;
        const { project, bid } = projectAndBidForParameters(currentBid);
        if (!project || !bid) {
          notify("warning", "Select a project and bid before saving.", {
            dfmaAction: { type: "open-panel", panel: "versions", label: "Open Versions" },
          });
          return;
        }
        if (!canWrite) {
          notify("warning", "Operator role required to save parameters.", {
            dfmaAction: { type: "open-panel", panel: "help", label: "Open Help" },
          });
          return;
        }
        if (!controls) return;

        let custom = {};
        try {
          custom = _parseCustomJson(controls.customArea.value);
        } catch (err) {
          notify("error", `Custom JSON invalid: ${err.message || err}`);
          return;
        }

        const finishRaw = controls.finishInput.value.trim();
        const payload = {
          material: controls.materialInput.value.trim(),
          tolerance_class: controls.toleranceSelect.value || null,
          surface_finish_ra_um: finishRaw === "" ? null : Number(finishRaw),
          geometric_reference_policy: controls.policySelect.value || null,
          step_handoff_decision_hints: _collectScopeHints(controls.scopeList),
          custom,
        };

        render({
          statusText: "Saving…",
          canWrite,
          saving: true,
          hasBid: true,
          material: payload.material,
          tolerance_class: payload.tolerance_class || "",
          surface_finish_ra_um: payload.surface_finish_ra_um ?? "",
          geometric_reference_policy: payload.geometric_reference_policy || "",
          step_handoff_decision_hints: payload.step_handoff_decision_hints,
          customJson: controls.customArea.value,
        });

        try {
          const result = await _saveParameters(project, bid, payload);
          loadedVersion = Number(result.version || loadedVersion);
          notify(
            "info",
            `STEP parameters saved (v${loadedVersion}) for ${project}/${bid}.`,
            { tag: "param.save.self", source: "parameter_box" },
          );
          publish("params:saved", {
            version: loadedVersion,
            project,
            bid,
          });
          await refresh();
        } catch (err) {
          notify("error", `Save failed: ${err.message || err}`, {
            dfmaAction: paramErrorAction(err),
          });
          render({
            statusText: `Save failed: ${err.message || err}`,
            canWrite,
            saving: false,
            hasBid: true,
            errored: true,
            material: payload.material,
            tolerance_class: payload.tolerance_class || "",
            surface_finish_ra_um: payload.surface_finish_ra_um ?? "",
            geometric_reference_policy: payload.geometric_reference_policy || "",
            step_handoff_decision_hints: payload.step_handoff_decision_hints,
            customJson: controls.customArea.value,
          });
        }
      });

      void refresh();

      return {
        refresh,
        dispose() {
          panel.replaceChildren();
        },
      };
    },
  };
}
