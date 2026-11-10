/**
 * C3 — LLM Box (docked feedback surface).
 *
 * Free-form feedback + structured project/scene reference chips. Submissions
 * append to viewer_feedback.jsonl via POST /v1/projects/{p}/bids/{b}/llm/feedback
 * with an enriched refs[] payload and optional Box A params snapshot. Read-only
 * chat tool definitions from GET /v1/chat/tools (AE-D6) are surfaced as helper
 * hints only — no execution.
 */
import { hostCurrentBid } from "./bid_prefix.js";
import { resolveGatewayAuth } from "./gateway_settings.js";
import { fetchWithDeadline } from "./fetch_deadline.js";
import { tr } from "./i18n.js";
// Phase 28 R7: notification_center.js moved to a lazy chunk (entry gzip is
// frozen). Resolve it once, keep synchronous shims for the dot + repaint.
let _notifApi = null;
const _notifWaiters = [];
void import("./notification_center.js").then((m) => {
  _notifApi = m;
  for (const fn of _notifWaiters.splice(0)) m.onNoticesChanged(fn);
});
function hasActionableNotice() {
  return _notifApi ? _notifApi.hasActionableNotice() : false;
}
function onNoticesChanged(fn) {
  if (_notifApi) return _notifApi.onNoticesChanged(fn);
  _notifWaiters.push(fn);
  return () => {
    const i = _notifWaiters.indexOf(fn);
    if (i >= 0) _notifWaiters.splice(i, 1);
  };
}

function createElement(tag, props = {}, children = []) {
  const el = document.createElement(tag);
  Object.assign(el, props);
  for (const c of children) {
    if (c == null) continue;
    el.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
  }
  return el;
}

function projectAndBid(currentBid) {
  const project = String(currentBid?.project || "").trim();
  const bid = String(currentBid?.bid || "").trim();
  if (project && bid) return { project, bid };
  const prefix = String(currentBid?.keyPrefix || currentBid?.key_prefix || "").trim();
  const parts = prefix.replace(/\/+$/g, "").split("/").filter(Boolean);
  if (parts.length >= 3 && (parts[0] === "luxon-bids" || parts[0] === "luxon")) {
    return { project: parts[1], bid: parts[2] };
  }
  if (parts.length >= 2) {
    return { project: parts[0], bid: parts[1] };
  }
  return { project: "", bid: "" };
}

/**
 * @param {object|null} cached — GET /parameters/step body
 * @returns {{version: number, parameters: object}|null}
 */
function paramsSnapshotFromCache(cached) {
  if (!cached || !Number(cached.version)) return null;
  const parameters = cached.parameters;
  if (!parameters || typeof parameters !== "object") return null;
  return { version: Number(cached.version), parameters };
}

/**
 * @param {object} parameters — step parameters payload
 * @returns {string}
 */
export function buildParamsContextPreamble(parameters) {
  const p = parameters && typeof parameters === "object" ? parameters : {};
  const lines = ["[STEP fabricator parameters]"];
  if (p.material) lines.push(`• Material: ${p.material}`);
  if (p.tolerance_class) lines.push(`• Tolerance class: ${p.tolerance_class}`);
  if (p.surface_finish_ra_um != null && p.surface_finish_ra_um !== "") {
    lines.push(`• Surface finish (Ra μm): ${p.surface_finish_ra_um}`);
  }
  if (p.geometric_reference_policy) {
    lines.push(`• Geometric reference policy: ${p.geometric_reference_policy}`);
  }
  const custom = p.custom && typeof p.custom === "object" && !Array.isArray(p.custom) ? p.custom : {};
  const customKeys = Object.keys(custom).slice(0, 3);
  for (const key of customKeys) {
    lines.push(`• ${key}: ${custom[key]}`);
  }
  return lines.join("\n");
}

/**
 * Parse a tag like ``project_slug:mdcc`` or ``scene:Coordination``.
 * @param {string} raw
 * @returns {{kind: "project"|"scene", id: string, globalId?: string}|null}
 */
export function parseRefTag(raw) {
  const text = String(raw || "").trim();
  if (!text) return null;
  const projectMatch = /^project_slug:(.+)$/i.exec(text);
  if (projectMatch) {
    return { kind: "project", id: projectMatch[1].trim().toLowerCase() };
  }
  const sceneMatch = /^scene:([^#]+)(?:#(.+))?$/i.exec(text);
  if (sceneMatch) {
    const ref = { kind: "scene", id: sceneMatch[1].trim() };
    const globalId = String(sceneMatch[2] || "").trim();
    if (globalId) ref.globalId = globalId;
    return ref;
  }
  return null;
}

async function fetchChatTools(auth) {
  const url = auth.gatewayUrl.replace(/\/+$/, "") + "/v1/chat/tools";
  const r = await fetchWithDeadline(url, {
    mode: "cors",
    cache: "no-store",
    headers: { Authorization: auth.authorization },
  });
  if (!r.ok) {
    throw new Error(`HTTP ${r.status}`);
  }
  return r.json();
}

async function fetchStepParameters(auth, project, bid) {
  const url =
    auth.gatewayUrl.replace(/\/+$/, "") +
    `/v1/projects/${encodeURIComponent(project)}/bids/${encodeURIComponent(bid)}/parameters/step`;
  const r = await fetchWithDeadline(url, {
    mode: "cors",
    cache: "no-store",
    headers: { Authorization: auth.authorization },
  });
  if (r.status === 404) {
    return { version: 0, parameters: {} };
  }
  if (!r.ok) {
    let detail = "";
    try {
      detail = await r.text();
    } catch {
      /* ignore */
    }
    throw new Error(`HTTP ${r.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`);
  }
  return r.json();
}

function registerReadOnlyTools(payload) {
  if (!payload || !Array.isArray(payload.tools)) {
    return [];
  }
  const safe = [];
  for (const t of payload.tools) {
    const meta = (t && t.metadata) || {};
    if (meta.write === true) continue;
    safe.push(t);
  }
  return safe;
}

async function postLlmFeedback(auth, project, bid, ctx, message, refs, paramsSnapshot) {
  const { project: p, bid: b } = projectAndBid(ctx.currentBid || {});
  const proj = project || p;
  const bidId = bid || b;
  if (!proj || !bidId) {
    throw new Error("missing project and bid");
  }
  const url =
    auth.gatewayUrl.replace(/\/+$/, "") +
    `/v1/projects/${encodeURIComponent(proj)}/bids/${encodeURIComponent(bidId)}/llm/feedback`;
  const body = {
    message: String(message || "").slice(0, 4000),
    compute_run_id: ctx.computeRunId || "",
    scene_id: ctx.activeSceneId || "",
    speckle_version_id: ctx.speckleVersionId || "",
    manifest_url: String(ctx.manifestUrl || ctx.activeManifestUrl || "").trim(),
    picked_entity_ids: ctx.pickedEntityId ? [ctx.pickedEntityId] : [],
    ifc_global_ids: ctx.pickedEntityGlobalId ? [ctx.pickedEntityGlobalId] : [],
    refs: refs.map((ref) => {
      const out = { kind: ref.kind, id: ref.id };
      if (ref.globalId) out.globalId = ref.globalId;
      return out;
    }),
  };
  if (paramsSnapshot) {
    body.params_snapshot = paramsSnapshot;
  }
  const r = await fetchWithDeadline(url, {
    method: "POST",
    mode: "cors",
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      Authorization: auth.authorization,
    },
    body: JSON.stringify(body),
  });
  if (!r.ok) {
    let detail = "";
    try {
      detail = await r.text();
    } catch {
      /* ignore */
    }
    throw new Error(`HTTP ${r.status}${detail ? `: ${detail.slice(0, 240)}` : ""}`);
  }
  return r.json();
}

function reading(extraCls, title) {
  const node = document.createElement("span");
  node.setAttribute("class", extraCls ? `luxon-pill ${extraCls}` : "luxon-pill");
  if (title) node.title = title;
  return node;
}

function renderChip(ref, onRemove) {
  const label =
    ref.kind === "project"
      ? `project:${ref.id}`
      : ref.globalId
        ? `scene:${ref.id}#${ref.globalId}`
        : `scene:${ref.id}`;
  const chip = reading("", label);
  chip.appendChild(document.createTextNode(label));
  const removeBtn = createElement("button", {
    type: "button",
    className: "llm-box-dismiss",
    textContent: "×",
    title: "Remove reference",
  });
  removeBtn.addEventListener("click", () => onRemove(ref));
  chip.appendChild(removeBtn);
  return chip;
}

/**
 * Boxes A–G sprint mount contract (charter §"Opus O"):
 *
 *   import { mountLLMBox } from "./llm_box.js";
 *   mountLLMBox(rootEl, { eventBus, host });
 *
 * Thin wrapper around `buildLlmBox(...)` — no behavioural change.
 * `buildLlmBox.mount` consumes `host` as the DOM element directly, so
 * the wrapper just forwards `rootEl`.
 *
 * @param {HTMLElement} rootEl
 * @param {{ eventBus?: object, host?: { currentBid?: object, gatewayConfig?: object } }} [opts]
 * @returns {{ id: string, title: string }}
 */
export function mountLLMBox(rootEl, opts = {}) {
  const host = opts.host || {};
  const spec = buildLlmBox({
    gatewayConfig: host.gatewayConfig || {},
    currentBid: hostCurrentBid(host) || {},
  });
  spec.mount(rootEl);
  return { id: spec.id, title: spec.title };
}

/**
 * @param {{ gatewayConfig?: object, currentBid?: object }} opts
 * @returns {{ id: string, title: string, mount: (host: HTMLElement) => void }}
 */
export function buildLlmBox({ gatewayConfig = {}, currentBid = {} } = {}) {
  return {
    id: "llm-box",
    title: "Product feedback",
    mount(host) {
      const ctx = () => ({
        currentBid,
        keyPrefix:
          currentBid.keyPrefix ||
          currentBid.spacesKeyPrefix ||
          gatewayConfig.keyPrefix ||
          "",
        computeRunId: currentBid.computeRunId || gatewayConfig.computeRunId || "",
        activeSceneId: currentBid.activeSceneId || gatewayConfig.activeSceneId || "",
        speckleVersionId: currentBid.speckleVersionId || gatewayConfig.speckleVersionId || "",
        manifestUrl: currentBid.manifestUrl || gatewayConfig.manifestUrl || "",
        activeManifestUrl: currentBid.activeManifestUrl || gatewayConfig.activeManifestUrl || "",
        pickedEntityId: currentBid.pickedEntityId || gatewayConfig.pickedEntityId || "",
        pickedEntityGlobalId:
          currentBid.pickedEntityGlobalId || gatewayConfig.pickedEntityGlobalId || "",
      });

      const projectRefs = [];
      const sceneRefs = [];
      let paramsCache = { version: 0, parameters: {} };
      let skipParamsNextSubmit = false;
      let paramsUnsubscribe = null;

      const root = createElement("div", { className: "llm-box", id: "llm-box" });
      const toggle = document.createElement("button");
      toggle.type = "button";
      toggle.className = "llm-box-toggle";
      toggle.dataset.feedbackToggle = "1";
      toggle.textContent = tr("Send feedback");
      let forced = null;
      const paintCollapse = () => {
        // C5: the form is a button until the person asks for it (or a notice
        // needs them) — an open bid no longer opens the form on its own.
        const open = hasActionableNotice() || forced === true;
        root.hidden = !open;
        toggle.hidden = open;
        toggle.setAttribute("aria-expanded", open ? "true" : "false");
      };
      toggle.addEventListener("click", () => {
        forced = root.hidden ? true : !hasActionableNotice() ? false : true;
        paintCollapse();
      });

      const messageEl = createElement("textarea", {
        className: "llm-box-message",
        rows: 4,
        placeholder: "Send product feedback…",
      });

      const tagInput = createElement("input", {
        type: "text",
        className: "llm-box-ref-input",
        placeholder: "project_slug:<slug> or scene:<scene_id>",
      });

      const projectRow = createElement("div", { className: "llm-box-ref-row" });
      const projectLabel = createElement("span", {
        className: "llm-box-ref-label",
        textContent: tr("Project refs"),
      });
      const projectChips = createElement("div", { className: "llm-box-refs" });

      const sceneRow = createElement("div", { className: "llm-box-ref-row" });
      const sceneLabel = createElement("span", {
        className: "llm-box-ref-label",
        textContent: tr("Scene refs"),
      });
      const sceneChips = createElement("div", { className: "llm-box-refs" });

      const toolHintsEl = createElement("div", { className: "llm-box-tool-hints" });
      const statusEl = createElement("div", { className: "llm-box-status" });
      const paramsChipSlot = createElement("div", { className: "llm-box-params-slot" });

      function redrawParamsChip() {
        paramsChipSlot.replaceChildren();
        if (skipParamsNextSubmit || !paramsCache.version) return;
        const chip = document.createElement("button");
        chip.type = "button";
        chip.setAttribute("class", "luxon-pill");
        chip.setAttribute("data-llm-params", "");
        chip.title = "Detach saved STEP parameters for the next submission";
        chip.appendChild(
          document.createTextNode(`params attached (v${paramsCache.version}) `),
        );
        const detachBtn = createElement("span", {
          className: "llm-box-dismiss",
          textContent: "✕",
        });
        chip.appendChild(detachBtn);
        chip.addEventListener("click", (ev) => {
          ev.preventDefault();
          skipParamsNextSubmit = true;
          redrawParamsChip();
        });
        paramsChipSlot.appendChild(chip);
      }

      function applyParamsCache(next) {
        paramsCache = {
          version: Number(next?.version) || 0,
          parameters:
            next?.parameters && typeof next.parameters === "object" ? next.parameters : {},
        };
        redrawParamsChip();
      }

      function redrawChips() {
        projectChips.replaceChildren(
          ...projectRefs.map((ref) =>
            renderChip(ref, (removed) => {
              const idx = projectRefs.indexOf(removed);
              if (idx >= 0) projectRefs.splice(idx, 1);
              redrawChips();
            }),
          ),
        );
        sceneChips.replaceChildren(
          ...sceneRefs.map((ref) =>
            renderChip(ref, (removed) => {
              const idx = sceneRefs.indexOf(removed);
              if (idx >= 0) sceneRefs.splice(idx, 1);
              redrawChips();
            }),
          ),
        );
      }

      function addRef(ref) {
        if (!ref || !ref.kind || !ref.id) return;
        const list = ref.kind === "project" ? projectRefs : sceneRefs;
        if (list.some((r) => r.kind === ref.kind && r.id === ref.id && r.globalId === ref.globalId)) {
          return;
        }
        list.push(ref);
        redrawChips();
      }

      function commitTagInput() {
        const parsed = parseRefTag(tagInput.value);
        if (!parsed) {
          statusEl.textContent = "Use project_slug:<slug> or scene:<scene_id>";
          return;
        }
        addRef(parsed);
        tagInput.value = "";
        statusEl.textContent = "";
      }

      tagInput.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") {
          ev.preventDefault();
          commitTagInput();
        }
      });

      const addBtn = createElement("button", {
        type: "button",
        className: "llm-box-add-ref",
        textContent: "+",
        title: "Add reference chip",
      });

      const picker = createElement("div", { className: "llm-box-picker", hidden: true });
      const projectOptions = Array.isArray(currentBid.projects) ? currentBid.projects : [];
      const sceneOptions = Array.isArray(currentBid.scenes) ? currentBid.scenes : [];
      if (currentBid.project && !projectOptions.some((p) => p.slug === currentBid.project)) {
        projectOptions.unshift({ slug: currentBid.project, label: currentBid.project });
      }
      if (currentBid.activeSceneId && !sceneOptions.some((s) => s.id === currentBid.activeSceneId)) {
        sceneOptions.unshift({
          id: currentBid.activeSceneId,
          label: currentBid.activeSceneId,
        });
      }

      for (const p of projectOptions) {
        const slug = String(p.slug || p.id || "").trim();
        if (!slug) continue;
        picker.appendChild(
          createElement("button", {
            type: "button",
            className: "llm-box-picker-item",
            textContent: `project:${slug}`,
            onclick: () => {
              addRef({ kind: "project", id: slug.toLowerCase() });
              picker.hidden = true;
            },
          }),
        );
      }
      for (const s of sceneOptions) {
        const sid = String(s.id || s.sceneId || "").trim();
        if (!sid) continue;
        picker.appendChild(
          createElement("button", {
            type: "button",
            className: "llm-box-picker-item",
            textContent: `scene:${sid}`,
            onclick: () => {
              addRef({ kind: "scene", id: sid });
              picker.hidden = true;
            },
          }),
        );
      }

      addBtn.addEventListener("click", () => {
        picker.hidden = !picker.hidden;
      });

      const closePickerOnEscape = (ev) => {
        if (ev.key !== "Escape" || picker.hidden) return;
        picker.hidden = true;
        ev.preventDefault();
        ev.stopPropagation();
        addBtn.focus?.();
      };
      picker.addEventListener("keydown", closePickerOnEscape);
      addBtn.addEventListener("keydown", closePickerOnEscape);
      tagInput.addEventListener("keydown", closePickerOnEscape);

      const submitBtn = createElement("button", {
        type: "button",
        className: "llm-box-submit",
        textContent: tr("Submit feedback"),
      });

      submitBtn.addEventListener("click", async () => {
        const rawMessage = messageEl.value.trim();
        if (!rawMessage) {
          statusEl.textContent = tr("Enter feedback before submitting.");
          return;
        }
        statusEl.textContent = "Sending…";
        submitBtn.disabled = true;
        const attachParams = !skipParamsNextSubmit;
        skipParamsNextSubmit = false;
        redrawParamsChip();
        try {
          const auth = await resolveGatewayAuth();
          if (!auth.configured) {
            throw new Error("gateway not configured");
          }
          const { project, bid } = projectAndBid(currentBid);
          const snapshot = attachParams ? paramsSnapshotFromCache(paramsCache) : null;
          let message = rawMessage;
          if (snapshot) {
            const preamble = buildParamsContextPreamble(snapshot.parameters);
            message = `${preamble}\n\n---\n\n${rawMessage}`;
          }
          const refs = [...projectRefs, ...sceneRefs];
          await postLlmFeedback(auth, project, bid, ctx(), message, refs, snapshot);
          messageEl.value = "";
          projectRefs.length = 0;
          sceneRefs.length = 0;
          redrawChips();
          statusEl.textContent = tr("Feedback submitted.");
        } catch (err) {
          statusEl.textContent = String(err && err.message ? err.message : err);
        } finally {
          submitBtn.disabled = false;
          redrawParamsChip();
        }
      });

      const tagRow = createElement("div", { className: "llm-box-ref-line" }, [
        tagInput,
        addBtn,
        picker,
      ]);

      const submitRow = createElement("div", { className: "llm-box-submit-row" }, [
        paramsChipSlot,
        submitBtn,
      ]);

      projectRow.append(projectLabel, projectChips);
      sceneRow.append(sceneLabel, sceneChips);

      const scrollBody = createElement("div", { className: "llm-box-body" });
      scrollBody.append(messageEl, projectRow, sceneRow, tagRow, toolHintsEl, statusEl);
      root.append(scrollBody, submitRow);
      host.replaceChildren(toggle, root);
      redrawChips();
      redrawParamsChip();
      paintCollapse();
      if (typeof host._luxonFeedbackUnsub === "function") host._luxonFeedbackUnsub();
      host._luxonFeedbackUnsub = onNoticesChanged(paintCollapse);

      const loadParamsAndTools = () => {
        const { project, bid } = projectAndBid(currentBid);
        return resolveGatewayAuth()
          .then(async (auth) => {
            if (!auth.configured) {
              toolHintsEl.textContent = "Connect gateway to see read-only chat tools.";
              return;
            }
            if (project && bid) {
              try {
                const loaded = await fetchStepParameters(auth, project, bid);
                applyParamsCache(loaded);
              } catch (err) {
                statusEl.textContent = String(err && err.message ? err.message : err);
              }
            }
            const payload = await fetchChatTools(auth);
            const tools = registerReadOnlyTools(payload);
            if (!tools.length) {
              toolHintsEl.textContent = "No read-only chat tools registered.";
              return;
            }
            toolHintsEl.replaceChildren(
              createElement("div", {
                className: "llm-box-tool-hints-title",
                textContent: "Read-only chat tools (hints only):",
              }),
              ...tools.map((t) => {
                const name = (t.function && t.function.name) || "tool";
                const desc = (t.function && t.function.description) || "";
                return createElement("div", {
                  className: "llm-box-tool-hint",
                  textContent: `${name}: ${desc}`,
                  title: desc,
                });
              }),
            );
          })
          .catch(() => {
            toolHintsEl.textContent = "Could not load chat tool hints.";
          });
      };

      void loadParamsAndTools();

      import("./event_bus.js")
        .then((mod) => {
          if (typeof mod.subscribe !== "function") return;
          paramsUnsubscribe = mod.subscribe("params:saved", (payload) => {
            if (!payload || typeof payload !== "object") return;
            applyParamsCache(payload);
          });
          mod.subscribe("bid:context_changed", () => {
            void loadParamsAndTools();
          });
        })
        .catch(() => {
          /* event bus optional until Opus lands feat/xbox-shell-o */
        });

      return () => {
        if (typeof paramsUnsubscribe === "function") paramsUnsubscribe();
      };
    },
  };
}
