/**
 * Deliverables panel (withdraw tray, Sprint 5 S5-7).
 *
 * Surfaces the Deliverable Tray APIs from Sprint 4:
 *   POST   /v1/deliverables                       create a draft
 *   GET    /v1/deliverables?prefix=               list under prefix
 *   GET    /v1/deliverables/{id}?prefix=          view JSON
 *   POST   /v1/deliverables/{id}/approve?prefix=  approver+ only
 *   POST   /v1/deliverables/{id}/withdraw/sign?prefix=  signed download URLs
 *   POST   /v1/deliverables/{id}/revoke?prefix=   admin only
 *
 * Auth: every request must carry Authorization: Bearer <token>. We use
 * resolveGatewayAuth() so the panel reuses the same Settings popover as
 * the rest of the viewer.
 *
 * The panel is hidden by main.js when /v1/me reports that the principal
 * lacks `operator` on the active project. When ACL is not configured the
 * panel is shown for every authenticated user (back-compat).
 */

import { onSettingsChange } from "./gateway_settings.js";
import { bidScopedFetch, isBidMoved, noteOpenBid } from "./bid_scoped_fetch.js";
import { subscribeBidContext } from "./state/bid_sync.js";
import { followPanelBidEvents } from "./panel_bid_events.js";
import { paintFailStatus } from "./status_pathway.js";
import { pathwayButton } from "./pathway_button.js";
import { scrollIntoViewRespectingMotion } from "./scroll_into_view.js";
import { attachClimbStrip } from "./climb_strip.js";
import { showNextStep } from "./next_steps/index.js";
import { mountStepHandoffStrip, STEP_HANDOFF_ONE_LINER } from "./step_handoff.js";
import { actuatorLockReason } from "./actuator_lock.js";
import { resolveOpenSnapshotPrefix } from "./active_bid_prefix.js";
import { packBidPrefix } from "./decision_space_review_bid.js";
import { tr } from "./i18n.js";
import { approveButtonTitle, approvedNextLine, explainAction } from "./action_explain.js";
import { mountSharePointReturnButton, RETURN_EMPTY_PACK, returnableFileCount } from "./sharepoint_return_ui.js";
import { packSpecButton } from "./pack_spec_face.js";
import { clearScopeCountPaint, emptyDeliverableGuide, issuedFormatLine, mountScopeCounts, moveOffEmptyScope, packContentsLabel } from "./withdraw_scope_counts.js";
import { mountWithdrawDoors } from "./withdraw_doors_face.js";
import { withdrawEffectTitle, withdrawScopeHint } from "./withdraw_scope_hint.js";
import { paintIssuedPackContract } from "./withdraw_issued_pack_paint.js";
import { mountPanelGuideLink } from "./panel_guide_link.js";
import { paintEaLuxonPill } from "./ea_luxon_pill.js";
import { presentWithdrawDialog } from "./withdraw_dialog.js";
import { mountWithdrawQueueJumper } from "./withdraw_queue_jumper.js";
import { mountIssueValidatedPack } from "./withdraw_issue_pack.js";
import { packLabel } from "./reason_words.js";

function el(tag, opts = {}, children = []) {
  const node = document.createElement(tag);
  if (opts.text != null) node.textContent = opts.text;
  if (opts.cls) node.className = opts.cls;
  if (opts.title) node.title = opts.title;
  if (opts.attrs) {
    for (const [k, v] of Object.entries(opts.attrs)) node.setAttribute(k, v);
  }
  for (const c of children) {
    if (c == null) continue;
    node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
  }
  return node;
}

function styleInline(node, css) {
  node.setAttribute("style", css);
  return node;
}

let _withdrawBid = () => "";
let _withdrawReadScope = () => "";

function _gatewayFetch(path, init = {}) {
  return bidScopedFetch(path, init, _withdrawReadScope, {
    unconfigured: "Not connected — open Chat → Settings and set Service URL + access token.",
  }).then(async (r) => {
    if (!r?.ok) {
      const detail = r ? await r.text().catch(() => "") : "";
      const error = new Error(
        `${path} HTTP ${r?.status || 0}${detail ? `: ${detail.slice(0, 240)}` : ""}`,
      );
      error.status = Number(r?.status) || 0;
      try {
        error.responseBody = JSON.parse(detail);
      } catch {
        error.responseBody = null;
      }
      throw error;
    }
    if (r.status === 204) return null;
    return r.json();
  });
}

/**
 * @param {HTMLElement} host
 * @param {{
 *   gateway?: string,
 *   bearer?: string,
 *   getActivePrefix: () => string,
 *   refreshOrchestrator?: () => void,
 *   hasRole?: (role: string) => boolean,
 *   onClose?: () => void,
 * }} opts
 */
export function mountWithdrawPanel(host, opts) {
  if (!host) return { dispose: () => {} };
  const getActivePrefix = typeof opts?.getActivePrefix === "function" ? opts.getActivePrefix : () => "";
  _withdrawBid = () => packBidPrefix(getActivePrefix);
  _withdrawReadScope = () => resolveOpenSnapshotPrefix(getActivePrefix) || _withdrawBid();
  const hasRole = typeof opts?.hasRole === "function" ? opts.hasRole : () => true;

  host.innerHTML = "";

  const header = el("div", { cls: "ea-header" }, [el("h4", { text: "Deliverables" })]);
  host.appendChild(header);
  mountPanelGuideLink(header, "withdraw");
  mountWithdrawQueueJumper(host, { getActivePrefix: () => _withdrawBid() });

  const subtitle = el("div", {
    cls: "ea-subtitle",
    text: tr(
      "Fab STEP release: create a fabrication pack → Approve → Withdraw for short-lived signed URLs. Inspect files first in Outputs Download.",
    ),
  });
  host.appendChild(subtitle);
  const handoffStrip = mountStepHandoffStrip(host, { current: "withdraw" });

  const statusBar = el("div", { cls: "ea-section-summary", text: "Open a published bid to load deliverables." });
  host.appendChild(statusBar);
  // In-door → out-door on one face (reads prove the provenance).
  const doorsHost = el("div");
  host.appendChild(doorsHost);

  const createForm = el("div");
  styleInline(
    createForm,
    "border:1px solid #2c2f36;border-radius:6px;padding:8px 10px;background:#1b1e25;margin:6px 0",
  );
  const createTitle = el("div", { text: "Create deliverable" });
  styleInline(createTitle, "font-weight:600;color:#d2d6dc;margin-bottom:4px");
  createForm.appendChild(createTitle);

  const scopeRow = el("div");
  styleInline(scopeRow, "display:flex;gap:8px;align-items:center;margin-bottom:6px;flex-wrap:wrap");
  const scopeLabel = el("label", { text: "Scope:" });
  styleInline(scopeLabel, "color:#d2d6dc;font-size:var(--lux-fs-xs, 0.8rem)");
  const scopeSelect = document.createElement("select");
  styleInline(
    scopeSelect,
    "background:#22262e;color:#d2d6dc;border:1px solid #2c2f36;border-radius:4px;padding:2px 6px",
  );
  // Wired scopes — each has a backend resolver that composes committed
  // Spaces objects (honest 409 when a prerequisite is missing).
  // 2026-08-20: boq_trade / revision_set / scene_bundle landed; offering
  // them is no longer a 501 dead-end.
  const scopes = ["fabrication_package", "factory_transmittal", "provenance_bundle", "boq_trade", "revision_set", "scene_bundle", "evidence_pack"];
  for (const val of scopes) {
    const opt = document.createElement("option");
    opt.value = val;
    opt.textContent = packLabel(val);
    scopeSelect.appendChild(opt);
  }
  scopeRow.appendChild(scopeLabel);
  scopeRow.appendChild(scopeSelect);
  createForm.appendChild(scopeRow);
  const scopeHint = el("div", { cls: "vlink-why", text: withdrawScopeHint(scopeSelect.value) });
  styleInline(scopeHint, "font-size:var(--lux-fs-xs, 0.8rem);color:#9aa1ad;margin:0 0 8px;line-height:1.4");
  scopeHint.dataset.withdrawScopeHint = "1";
  createForm.appendChild(scopeHint);
  let scopeCounts = null;
  let emptyHint = null;
  let emptyHandoff = null;
  let emptyStepBtn = null;
  const syncScopeHint = () => {
    const entry = scopeCounts?.get?.(scopeSelect.value);
    const base = withdrawScopeHint(scopeSelect.value, entry);
    const formats = issuedFormatLine(scopeCounts?.formats, scopeSelect.value);
    scopeHint.textContent = formats ? `${base} ${formats}` : base;
  };
  const paintEmptyGuide = () => {
    const guide = emptyDeliverableGuide(scopeSelect.value, scopeCounts);
    if (emptyHint) emptyHint.textContent = guide.line;
    if (emptyHandoff) emptyHandoff.textContent = guide.stepHandoff ? tr(STEP_HANDOFF_ONE_LINER) : "";
    if (emptyStepBtn) { emptyStepBtn.hidden = !guide.stepHandoff; emptyStepBtn.style.display = guide.stepHandoff ? "" : "none"; }
    if (!guide.stepHandoff) {
      subtitle.textContent = tr("This bid has no STEP pack. Create draft on the Scope selected below, then Approve.");
      handoffStrip?.remove();
    }
  };
  scopeSelect.addEventListener("change", () => {
    scopeSelect.dataset.scopePicked = "1";
    syncScopeHint();
    paintEmptyGuide();
  });

  // Progressive disclosure (field feedback 2026-08-27: a raw JSON box reads
  // as "fill in the blank") — the default pack needs no filters at all.
  const filtersDetails = document.createElement("details");
  const filtersSummary = document.createElement("summary");
  filtersSummary.textContent = tr("Advanced: filters (optional — leave closed for the full pack)");
  styleInline(filtersSummary, "color:#9aa1ad;font-size:var(--lux-fs-xs, 0.8rem);cursor:pointer;margin-bottom:2px");
  filtersDetails.appendChild(filtersSummary);
  const filtersInput = document.createElement("textarea");
  filtersInput.rows = 2;
  filtersInput.value = "{}";
  filtersInput.placeholder = '{"part_types": ["cabinet"]}';
  styleInline(
    filtersInput,
    "width:100%;background:#161920;color:#d2d6dc;border:1px solid #2c2f36;border-radius:4px;padding:4px 6px;font-family:ui-monospace,monospace;font-size:var(--lux-fs-xs, 0.8rem)",
  );
  filtersDetails.appendChild(filtersInput);
  createForm.appendChild(filtersDetails);

  const createActions = el("div", { cls: "panel-quick-actions" });
  const createBtn = el("button", { cls: "panel-quick-btn", text: tr("Create draft") });
  createBtn.setAttribute("type", "button");
  const createMsg = el("span", { cls: "ea-ops-footer" });
  styleInline(createMsg, "margin-left:8px;color:#9aa1ad");
  createActions.appendChild(createBtn);
  createActions.appendChild(createMsg);
  createForm.appendChild(createActions);
  const createFix = el("div", { cls: "panel-quick-actions" });
  createForm.appendChild(createFix);
  host.appendChild(createForm);

  function syncCreateLock() {
    const hasBid = Boolean(_withdrawBid());
    const canWrite = hasRole("operator");
    const reason = actuatorLockReason({ hasBid, canWrite, writeRole: "operator" });
    createBtn.disabled = Boolean(reason);
    createBtn.title = reason || explainAction("withdraw_create_draft");
    createFix.replaceChildren();
    if (reason) createMsg.textContent = reason;
    else if (/Open a project and bid first|Read-only —/.test(createMsg.textContent || "")) {
      createMsg.textContent = "";
    }
    if (!hasBid) {
      createFix.appendChild(pathwayButton("Open Versions →", { id: "versions" }));
    } else if (!canWrite) {
      createFix.appendChild(pathwayButton("Open Help →", { id: "help" }));
    }
  }
  syncCreateLock();

  // Harness map S8: climb presence beside the as-built/evidence glance.
  const climbStrip = attachClimbStrip({ host, getPrefix: () => _withdrawBid() });
  const listHeader = el("div");
  styleInline(listHeader, "display:flex;align-items:center;gap:8px;margin:6px 0");
  const refreshBtn = el("button", { cls: "panel-quick-btn", text: "Refresh" });
  refreshBtn.setAttribute("type", "button");
  const listTitle = el("div", { text: "Deliverables under this prefix" });
  styleInline(listTitle, "font-weight:600;color:#d2d6dc");
  listHeader.appendChild(listTitle);
  listHeader.appendChild(refreshBtn);
  host.appendChild(listHeader);

  const listHost = el("div");
  host.appendChild(listHost);

  const modalRoot = el("div");
  styleInline(
    modalRoot,
    "display:none;position:fixed;inset:0;background:rgba(0,0,0,0.55);z-index:9999;align-items:center;justify-content:center",
  );
  const modalCard = el("div");
  styleInline(
    modalCard,
    "background:#1b1e25;color:#d2d6dc;border:1px solid #2c2f36;border-radius:8px;padding:14px;width:min(520px,calc(100vw - 24px));max-height:min(80vh,640px);overflow:auto;box-sizing:border-box",
  );
  modalRoot.appendChild(modalCard);

  function openModal(title, contentNodes, footerNodes = []) {
    presentWithdrawDialog({
      modalRoot,
      modalCard,
      el,
      title,
      contentNodes,
      footerNodes,
      prefix: _withdrawBid(),
      styleInline,
    });
  }

  let listRead = 0;
  async function loadList() {
    const generation = ++listRead;
    liveUpdates.sync();
    noteOpenBid(_withdrawReadScope);
    climbStrip.refresh();
    const prefix = _withdrawBid();
    if (!prefix) {
      statusBar.textContent = "No snapshot open. Open Versions, pick a project and bid.";
      statusBar.appendChild(pathwayButton("Open Versions →", { id: "versions" }));
      statusBar.appendChild(pathwayButton("Open Purchase Orders →", { id: "procurement" }));
      listHost.innerHTML = "";
      doorsHost.innerHTML = "";
      clearScopeCountPaint(scopeSelect);
      void mountWithdrawDoors(doorsHost, { prefix: "", gatewayFetchJson: _gatewayFetch });
      return;
    }
    statusBar.textContent = `Loading deliverables for this bid…`;
    emptyHint = null;
    emptyHandoff = null;
    emptyStepBtn = null;
    listHost.innerHTML = "";
    void mountWithdrawDoors(doorsHost, { prefix, gatewayFetchJson: _gatewayFetch,
      isCurrent: () => generation === listRead && prefix === _withdrawBid() });
    void mountScopeCounts(scopeSelect, { prefix, gatewayFetchJson: _gatewayFetch, onMoved: syncScopeHint,
      isCurrent: () => generation === listRead && prefix === _withdrawBid() }).then(
      (counts) => {
        if (generation !== listRead || prefix !== _withdrawBid()) return;
        scopeCounts = counts;
        syncScopeHint();
        paintEmptyGuide();
      },
    );
    try {
      const data = await _gatewayFetch(`/v1/deliverables?prefix=${encodeURIComponent(prefix)}`);
      if (generation !== listRead || prefix !== _withdrawBid()) return;
      const rows = Array.isArray(data?.deliverables) ? data.deliverables : [];
      if (!rows.length) {
        const empty = el("div", { cls: "ea-empty" });
        empty.appendChild(el("strong", { text: tr("No deliverables yet.") }));
        emptyHint = el("div");
        emptyHandoff = el("div");
        empty.appendChild(emptyHint);
        empty.appendChild(emptyHandoff);
        empty.appendChild(
          pathwayButton(tr("Do this: Create draft (form above) →"), { id: "withdraw" }, {
            next: true,
            primary: true,
            onClick: () => {
              try {
                scrollIntoViewRespectingMotion(createForm, { block: "start" });
                createBtn.focus();
              } catch {
                /* focus is best-effort */
              }
            },
          }),
        );
        empty.appendChild(pathwayButton(tr("Open Outputs →"), { id: "outputs" }));
        emptyStepBtn = pathwayButton(tr("Open STEP library →"), { id: "components" });
        empty.appendChild(emptyStepBtn);
        paintEmptyGuide();
        // A confirmed Purchase Order is the usual upstream of a hand-off — keep
        // the path to it visible even before the first deliverable exists.
        empty.appendChild(pathwayButton(tr("Open Purchase Orders →"), { id: "procurement" }));
        empty.appendChild(pathwayButton(tr("Open Platform Command →"), { id: "manufacturing" }));
        listHost.appendChild(empty);
        statusBar.textContent = `0 deliverables on this bid.`;
        return;
      }
      renderRows(rows, prefix);
      statusBar.textContent = `${rows.length} deliverable${rows.length === 1 ? "" : "s"} on this bid.`;
    } catch (e) {
      if (isBidMoved(e) || generation !== listRead || prefix !== _withdrawBid()) return;
      paintFailStatus(statusBar, tr("Could not load deliverables"), e);
      listHost.appendChild(pathwayButton("Open Versions →", { id: "versions" }));
    }
  }

  function renderRows(rows, prefix) {
    listHost.innerHTML = "";
    // U4-a — a pure viewer sees rows but no mutation buttons; say WHY and
    // which role acts, instead of leaving an unexplained gap in the table.
    if (!hasRole("approver") && !hasRole("operator") && !hasRole("admin")) {
      listHost.appendChild(
        el("div", {
          cls: "step-dec-rbac-hint",
          text:
            "Read-only view — approving needs the approver role, withdrawing the operator role, revoking the admin role.",
        }),
      );
      listHost.appendChild(pathwayButton("Open Help →", { id: "help" }));
    }
    const table = el("table", { cls: "ea-table ea-ops-table" });
    table.appendChild(
      el("thead", {}, [
        el("tr", {}, ["id", "scope", "status", "created (UTC)", "contents", "actions"].map((h) => el("th", { text: h }))),
      ]),
    );
    const tbody = el("tbody");
    for (const d of rows) {
      const status = String(d?.approval?.status || "draft");
      const cls =
        status === "approved"
          ? "ea-pill-ok"
          : status === "revoked"
          ? "ea-pill-fail"
          : "ea-pill-warn";
      const actions = el("div", { cls: "panel-quick-actions" });
      const viewBtn = el("button", { cls: "panel-quick-btn", text: "View" });
      viewBtn.setAttribute("type", "button");
      viewBtn.addEventListener("click", () => {
        const pre = document.createElement("pre");
        styleInline(
          pre,
          "background:#161920;color:#9aa1ad;border:1px solid #2c2f36;border-radius:4px;padding:8px;font-family:ui-monospace,monospace;font-size:var(--lux-fs-xs, 0.8rem);max-height:60vh;overflow:auto",
        );
        pre.textContent = JSON.stringify(d, null, 2);
        const pack = paintIssuedPackContract(d);
        styleInline(pack, "color:#d2d6dc;font-size:var(--lux-fs-xs, 0.8rem);margin-bottom:8px;max-width:640px");
        openModal(`Deliverable ${d.deliverable_id}`, [pack, pre]);
      });
      actions.appendChild(viewBtn);

      let approveBtn = null;
      if (hasRole("approver")) {
        approveBtn = el("button", {
          cls: "panel-quick-btn panel-quick-btn--go",
          text: "Approve",
          title: approveButtonTitle(d?.scope?.type),
        });
        approveBtn.setAttribute("type", "button");
        approveBtn.addEventListener("click", () => promptApprove(d, prefix));
        if (status === "approved" || status === "revoked") approveBtn.disabled = true;
        actions.appendChild(approveBtn);
      } else if (status !== "approved" && status !== "revoked") {
        // U4-a — the row is waiting on a role this user doesn't have; show an
        // inert state instead of silently omitting the Approve button.
        const waiting = paintEaLuxonPill({ cls: "ea-pill-warn", text: "awaiting approver" });
        waiting.title = approveButtonTitle(d?.scope?.type);
        actions.appendChild(waiting);
        const waitNext = el("div", { cls: "withdraw-next-step" });
        styleInline(waitNext, "margin-top:4px;max-width:280px");
        showNextStep(waitNext, { id: "awaiting_approver_role", primary: false });
        actions.appendChild(waitNext);
      }
      if (hasRole("operator")) {
        const withdrawBtn = el("button", {
          cls: "panel-quick-btn panel-quick-btn--danger",
          text: "Withdraw",
        });
        withdrawBtn.setAttribute("type", "button");
        withdrawBtn.title = withdrawEffectTitle(d?.scope?.type, status);
        withdrawBtn.addEventListener("click", async () => {
          // In-flight guard: a withdraw signs fresh URLs and is an approver-
          // scoped mutation — a double-click must not fire two POSTs.
          if (withdrawBtn.disabled) return;
          withdrawBtn.disabled = true;
          try {
            await doWithdraw(d, prefix);
          } finally {
            withdrawBtn.disabled = false;
          }
        });
        const returnFirst = status === "approved" && String(d?.scope?.type || "") !== "fabrication_package";
        if (status !== "approved") {
          withdrawBtn.disabled = true;
          actions.appendChild(withdrawBtn);
          if (hasRole("approver") && status !== "revoked") {
            actions.appendChild(
              pathwayButton(tr("Approve first →"), { id: "withdraw" }, {
                next: true,
                onClick: () => {
                  try {
                    approveBtn?.focus();
                  } catch {
                    /* focus is best-effort */
                  }
                },
              }),
            );
          }
        } else if (!returnFirst) {
          actions.appendChild(withdrawBtn);
        }
        // Return lane — copy approved outputs back to the tenant SharePoint.
        try {
          mountSharePointReturnButton(actions, {
            deliverable: d,
            prefix,
            gatewayFetchJson: _gatewayFetch,
            openModal,
            el,
          });
        } catch {
          /* return lane is best-effort chrome */
        }
        if (returnFirst) actions.appendChild(withdrawBtn);
      }
      if (hasRole("admin")) {
        const revokeBtn = el("button", {
          cls: "panel-quick-btn panel-quick-btn--danger",
          text: "Revoke",
        });
        revokeBtn.setAttribute("type", "button");
        revokeBtn.addEventListener("click", () => promptRevoke(d, prefix));
        if (status === "revoked") revokeBtn.disabled = true;
        actions.appendChild(revokeBtn);
      }

      // Sign-off trail lives on founder Release sign-off History (Decide register).
      const viewDecisions = el("button", {
        cls: "panel-quick-btn",
        text: "View decisions →",
      });
      viewDecisions.setAttribute("type", "button");
      viewDecisions.title = tr(
        "Opens founder Release sign-off History. Next: read the deliverable decision trail. Basis: History lane on that panel — not a second Approve.",
      );
      viewDecisions.addEventListener("click", () => {
        try {
          window.eventBus?.publish?.("request:open_panel", { id: "ea" });
        } catch {
          /* deep-link is best-effort */
        }
      });
      actions.appendChild(viewDecisions);
      actions.appendChild(packSpecButton(d, prefix, _gatewayFetch)); // V11: test standard · truth per spec row
      if (String(d?.scope?.type || "") === "factory_transmittal") {
        const pack = paintIssuedPackContract(d);
        styleInline(pack, "color:#9aa1ad;font-size:var(--lux-fs-xs, 0.8rem);max-width:280px;margin-top:4px");
        actions.appendChild(pack);
      }

      tbody.appendChild(
        el("tr", { attrs: { "data-deliverable-id": String(d.deliverable_id || "") } }, [
          el("td", { text: String(d.deliverable_id || ""), title: String(d.deliverable_id || "") }),
          el("td", { text: String(d?.scope?.type || "") }),
          el("td", {}, [paintEaLuxonPill({ cls, text: status })]),
          el("td", { text: String(d.created_at_utc || "") }),
          el("td", { text: packContentsLabel(d.contents), title: packContentsLabel(d.contents) }),
          el("td", {}, [actions]),
        ]),
      );
    }
    table.appendChild(tbody);
    listHost.appendChild(table);
  }

  function promptApprove(d, prefix) {
    if (returnableFileCount(d) === 0) {
      showNextStep(statusBar, { id: "empty_fabrication_package", message: RETURN_EMPTY_PACK });
      return;
    }
    const notesInput = document.createElement("textarea");
    notesInput.rows = 3;
    notesInput.placeholder = "Override notes (required if release gate is not pass)";
    styleInline(
      notesInput,
      "width:100%;box-sizing:border-box;background:#161920;color:#d2d6dc;border:1px solid #2c2f36;border-radius:4px;padding:4px 6px;font-family:ui-monospace,monospace;font-size:var(--lux-fs-xs, 0.8rem)",
    );
    const nextLine = el("p", { text: approveButtonTitle(d?.scope?.type) });
    nextLine.dataset.approveNext = "1";
    const submit = el("button", {
      cls: "panel-quick-btn panel-quick-btn--go",
      text: "Approve",
    });
    submit.setAttribute("type", "button");
    submit.addEventListener("click", async () => {
      submit.disabled = true;
      try {
        await _gatewayFetch(
          `/v1/deliverables/${encodeURIComponent(d.deliverable_id)}/approve?prefix=${encodeURIComponent(prefix)}`,
          {
            method: "POST",
            body: JSON.stringify({ override_notes: notesInput.value || "" }),
          },
        );
        modalRoot.style.display = "none";
        _publishDecisionPulse("deliverable_approved", d.deliverable_id, prefix);
        await loadList();
        statusBar.textContent = `${statusBar.textContent} ${approvedNextLine(d?.scope?.type)}`.trim();
      } catch (e) {
        // S12 — guided 409s instead of a generic failure line (the same UX
        // procurement's confirm already has): tell the operator exactly what
        // the gateway needs.
        const raw = String(e instanceof Error ? e.message : e);
        let msg = `Approve failed: ${raw}`;
        let nextId = "";
        let errPathways = [];
        if (raw.includes("no files to return")) {
          msg = RETURN_EMPTY_PACK;
          nextId = "empty_fabrication_package";
        } else if (raw.includes("requires_override_notes")) {
          msg =
            "The release gate is not green — enter an override note above, then Approve again. The note is audit-trailed with your sign-off.";
          notesInput.focus();
          nextId = "release_gate_not_green";
        } else if (raw.includes("already_approved")) {
          msg = "Already approved by someone else — refresh to see who signed it off.";
          errPathways = [
            pathwayButton(tr("Refresh list →"), { id: "withdraw" }, {
              onClick: () => {
                modalRoot.style.display = "none";
                void loadList();
              },
            }),
          ];
        } else if (raw.includes("cannot_approve_revoked")) {
          msg = "This deliverable was revoked — a revoked deliverable cannot be approved.";
          errPathways = [pathwayButton("Open Help →", { id: "help" })];
        } else {
          errPathways = [
            pathwayButton("Open Help →", { id: "help" }),
            pathwayButton("Open Versions →", { id: "versions" }),
          ];
        }
        const errHost = el("div");
        styleInline(errHost, "margin-top:6px");
        if (nextId) {
          showNextStep(errHost, { id: nextId, message: msg });
        } else {
          errHost.appendChild(el("div", { text: msg }));
          styleInline(errHost, "color:#f5a;margin-top:6px");
          for (const btn of errPathways) errHost.appendChild(btn);
        }
        modalCard.appendChild(errHost);
      } finally {
        submit.disabled = false;
      }
    });
    openModal(`Approve deliverable ${d.deliverable_id}`, [nextLine, notesInput], [submit]);
  }

  // S12 c3 — join the decision pulse: deliverable lifecycle moves publish the
  // same `decision:row_added` contract EA/STEP use, so the strip, register and
  // timeline refresh instantly instead of waiting out their polls.
  function _publishDecisionPulse(kind, deliverableId, prefix) {
    try {
      window.eventBus?.publish?.("decision:row_added", {
        source: "withdraw_panel",
        kind,
        deliverable_id: deliverableId || null,
        key_prefix: prefix || null,
        at: Date.now(),
      });
    } catch {
      /* pulse is best-effort */
    }
  }

  async function doWithdraw(d, prefix) {
    try {
      const data = await _gatewayFetch(
        `/v1/deliverables/${encodeURIComponent(d.deliverable_id)}/withdraw/sign?prefix=${encodeURIComponent(prefix)}`,
        {
          method: "POST",
          body: JSON.stringify({ max_ttl_seconds: 600 }),
        },
      );
      const signed = Array.isArray(data?.signed_urls) ? data.signed_urls : [];
      const pack = paintIssuedPackContract(data);
      styleInline(pack, "color:#d2d6dc;font-size:var(--lux-fs-xs, 0.8rem);margin-bottom:8px;max-width:640px");
      const list = el("ul");
      styleInline(list, "list-style:none;padding:0;margin:6px 0;max-height:50vh;overflow:auto");
      if (!signed.length) {
        const emptyHost = el("div");
        showNextStep(emptyHost, { id: "no_signed_urls_returned" });
        openModal(`Signed URLs for ${d.deliverable_id}`, [pack, emptyHost]);
        return;
      }
      for (const row of signed) {
        const li = document.createElement("li");
        styleInline(li, "margin-bottom:6px;border-bottom:1px solid #2c2f36;padding-bottom:4px");
        const a = el("a", { text: String(row.spaces_key || ""), title: String(row.spaces_key || "") });
        a.href = String(row.url || "");
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        styleInline(a, "color:#7cb8ff;display:block;word-break:break-all;font-family:ui-monospace,monospace;font-size:var(--lux-fs-xs, 0.8rem)");
        const exp = el("div", { text: `expires: ${row.expires_at_utc || ""}` });
        styleInline(exp, "color:#9aa1ad;font-size:var(--lux-fs-xs, 0.8rem)");
        li.appendChild(a);
        li.appendChild(exp);
        list.appendChild(li);
      }
      const note = el("div", {
        text: tr(
          "Signed URLs issued — links last 10 minutes; Withdraw again anytime for fresh links. Audit trail records withdrawn; status stays approved until revoke.",
        ),
      });
      styleInline(note, "color:#9aa1ad;font-size:var(--lux-fs-xs, 0.8rem);margin-bottom:6px");
      const nextClimb = el("div");
      styleInline(nextClimb, "display:flex;flex-wrap:wrap;gap:6px;margin-top:8px");
      nextClimb.appendChild(
        pathwayButton(tr("Do this: Open Purchase Orders →"), { id: "procurement" }, {
          next: true,
          primary: true,
        }),
      );
      nextClimb.appendChild(pathwayButton(tr("Open Vendors →"), { id: "vendor_catalog" }));
      _publishDecisionPulse("deliverable_withdrawn", d.deliverable_id, prefix);
      openModal(`Signed URLs for ${d.deliverable_id}`, [pack, note, list, nextClimb]);
    } catch (e) {
      const failHost = el("div");
      showNextStep(failHost, {
        id: "withdraw_sign_failed",
        message: e instanceof Error ? e.message : String(e),
      });
      openModal(`Withdraw failed`, [failHost]);
    }
  }

  function promptRevoke(d, prefix) {
    const reasonInput = document.createElement("input");
    reasonInput.type = "text";
    reasonInput.placeholder = "Reason (optional)";
    styleInline(
      reasonInput,
      "width:320px;background:#161920;color:#d2d6dc;border:1px solid #2c2f36;border-radius:4px;padding:4px 6px;font-size:var(--lux-fs-xs, 0.8rem)",
    );
    const confirmLine = el("div", {
      // Honest semantics (S12): revoke blocks NEW signed links immediately;
      // S3 cannot recall presigned URLs that were already issued — those
      // keep working until their expiry (this panel mints 10-minute links).
      text: `This will mark ${d.deliverable_id} as revoked: no new signed links can be created. Links already issued keep working until they expire (≤10 minutes for links minted here).`,
    });
    styleInline(confirmLine, "color:#f5c97c;margin-bottom:6px");
    const submit = el("button", { cls: "panel-quick-btn", text: "Confirm revoke" });
    submit.setAttribute("type", "button");
    submit.addEventListener("click", async () => {
      submit.disabled = true;
      try {
        await _gatewayFetch(
          `/v1/deliverables/${encodeURIComponent(d.deliverable_id)}/revoke?prefix=${encodeURIComponent(prefix)}`,
          {
            method: "POST",
            body: JSON.stringify({ reason: reasonInput.value || "" }),
          },
        );
        modalRoot.style.display = "none";
        _publishDecisionPulse("deliverable_revoked", d.deliverable_id, prefix);
        await loadList();
      } catch (e) {
        const errLine = el("div", { text: `Revoke failed: ${e instanceof Error ? e.message : e}` });
        styleInline(errLine, "color:#f5a;margin-top:6px");
        modalCard.appendChild(errLine);
      } finally {
        submit.disabled = false;
      }
    });
    openModal(`Revoke ${d.deliverable_id}`, [confirmLine, reasonInput], [submit]);
  }

  createBtn.addEventListener("click", async () => {
    syncCreateLock();
    if (createBtn.disabled) return;
    const prefix = _withdrawBid();
    if (!prefix) {
      showNextStep(createMsg, { id: "no_prefix_deliverable" });
      return;
    }
    let filters = {};
    const raw = filtersInput.value.trim() || "{}";
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        filters = parsed;
      } else {
        createMsg.textContent = "Filters must be a JSON object.";
        return;
      }
    } catch (e) {
      createMsg.textContent = `Filters JSON invalid: ${e instanceof Error ? e.message : e}`;
      return;
    }
    createBtn.disabled = true;
    createMsg.textContent = "Creating…";
    try {
      const body = {
        key_prefix: prefix,
        scope: { type: scopeSelect.value, filters },
      };
      const created = await _gatewayFetch("/v1/deliverables", {
        method: "POST",
        body: JSON.stringify(body),
      });
      const n = Array.isArray(created?.contents) ? created.contents.length : 0;
      const id = created?.deliverable_id || "";
      if (n === 0) {
        showNextStep(createMsg, { id: "empty_fabrication_package" });
        const moved = moveOffEmptyScope(scopeSelect, scopeCounts);
        if (moved) {
          syncScopeHint();
          createMsg.appendChild(el("div", { text: moved }));
        }
      } else {
        createMsg.textContent = `Created ${id} (${n} file${n === 1 ? "" : "s"}). Next: Approve (approver).`;
      }
      _publishDecisionPulse("deliverable_created", id, prefix);
      await loadList();
      if (hasRole("approver") && id && n > 0) {
        createFix.replaceChildren(
          pathwayButton(tr("Approve first →"), { id: "withdraw" }, {
            next: true,
            onClick: () => {
              const esc =
                typeof CSS !== "undefined" && typeof CSS.escape === "function"
                  ? CSS.escape(id)
                  : id.replace(/["\\\]]/g, "\\$&");
              const row = listHost.querySelector(`tr[data-deliverable-id="${esc}"]`);
              const btn = row?.querySelector(".panel-quick-btn--go");
              try {
                scrollIntoViewRespectingMotion(row, { block: "nearest" });
                btn?.focus();
              } catch {
                /* focus is best-effort */
              }
            },
          }),
        );
      }
      syncCreateLock();
    } catch (e) {
      const msg = String(e?.message || e);
      const is409 = /HTTP 409/.test(msg);
      if (is409) {
        // Scope 409s are prerequisite gaps ("Process the bid first", "record
        // an approval"), not concurrency clashes — show the server's named
        // fix instead of "someone got there first" (field UAT).
        const detail = msg.replace(/^.*HTTP 409:?\s*/, "").trim();
        createMsg.textContent =
          detail || tr("This scope is not ready yet — Process the bid first.");
        createFix.replaceChildren(
          pathwayButton("Open Versions →", { id: "versions" }),
        );
      } else {
        paintFailStatus(createMsg, tr("Could not create the deliverable"), e);
        createFix.replaceChildren(pathwayButton("Open Versions →", { id: "versions" }));
      }
    } finally {
      if (!createFix.childElementCount) syncCreateLock();
      if (
        !hasRole("approver") &&
        /Next: Approve/.test(createMsg.textContent || "")
      ) {
        createFix.appendChild(pathwayButton("Open Help →", { id: "help" }));
      }
    }
  });

  // V5 — the Go pathway (issueValidatedPack) pre-selects the validated pack
  // and reveals the 1-click create; it drives createBtn, the real POST path.
  const issuePack = mountIssueValidatedPack({ createForm, scopeSelect, createBtn, createMsg,
    onScope: () => { syncScopeHint(); paintEmptyGuide(); } });

  refreshBtn.addEventListener("click", () => void loadList());

  function open() {
    // open() means VISIBLE — the data-only version left every deep-link
    // ("Open Deliverables →") on a mounted-but-invisible panel (caught by
    // the first mission walk). Sweep 2026-09-01: refetch on EVERY open —
    // the once-only guard left a PO confirmed elsewhere invisible here.
    host.classList.add("visible");
    void loadList();
    climbStrip.refresh();
  }

  const stopSettings = onSettingsChange(() => {
    if (host.classList.contains("visible")) {
      void loadList();
    }
  });

  // S12 c4 — refetch when the active bid switches while the panel is open.
  const stopBid = subscribeBidContext({
    isVisible: () => host.classList.contains("visible"),
    refresh: () => {
      syncCreateLock();
      climbStrip.refresh();
      return loadList();
    },
    also: ["decision:row_added", "ingest:row_added"],
  });
  const liveUpdates = followPanelBidEvents({ host, getPrefix: _withdrawBid, refresh: loadList,
    isVisible: () => host.classList.contains("visible") });

  return {
    open,
    refresh: () => void loadList(),
    /**
     * Pre-fill the create form and submit immediately. Used by S5-8
     * add-to-tray hooks from other panels.
     */
    addToTray: async ({ type, filters }) => {
      const prefix = _withdrawBid();
      if (!prefix) {
        showNextStep(statusBar, { id: "no_prefix_deliverable" });
        return null;
      }
      scopeSelect.value = String(type || "fabrication_package");
      scopeSelect.dataset.scopePicked = "1";
      filtersInput.value = JSON.stringify(filters || {}, null, 2);
      createBtn.click();
      return null;
    },
    dispose: () => {
      listRead += 1;
      liveUpdates.dispose(); stopBid(); stopSettings(); issuePack.dispose();
      host.innerHTML = "";
    },
  };
}
