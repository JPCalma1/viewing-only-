/**
 * Picker pull + delta clicks — extracted so workspace_picker.js stays thin.
 * Pull waits for the host. Delta Select revised fills the selection; the
 * human still clicks Pull (no silent re-sync).
 */

import { tr } from "../i18n.js";
import {
  PULL_BIND,
  PULL_AGAIN,
  PULL_CHECK,
  pullConflictLine,
  PULL_SIGN_IN,
  pullOperationLine,
  pullOtherBidLine,
  pullWorkingLine,
  reconcilePullOperation,
} from "../sharepoint_pull_operation_client.js";

const AUTH_RE = /401|expired|sign in again|bad token|invalid_grant|AADSTS|authentication/i;
const ACCESS_RE = /403|access denied|accessDenied|operator role|not authorized|permission/i;

function clearRecovery(statusEl) {
  statusEl?.parentElement?.querySelector("[data-pull-recovery]")?.remove();
}

function mountRecovery(statusEl, label, kind, onClick) {
  const parent = statusEl?.parentElement;
  if (!parent) return;
  clearRecovery(statusEl);
  const doc = statusEl.ownerDocument;
  const btn = doc.createElement("button");
  btn.type = "button";
  btn.dataset.pullRecovery = kind;
  btn.textContent = tr(label);
  btn.addEventListener("click", () => {
    try {
      onClick();
    } catch {
      /* the status line still names the transfer */
    }
  });
  statusEl.insertAdjacentElement("afterend", btn);
}

function mountSwitchBack(statusEl, opts) {
  mountRecovery(statusEl, "Switch in Versions →", "switch-bid", () => {
    try {
      opts.close?.();
    } catch {
      /* picker close is best-effort */
    }
    import("../event_bus.js").then(({ publish }) => {
      publish("request:open_panel", { id: "versions" });
    });
  });
}

/**
 * @param {object} [delta]
 * @returns {object[]} descriptors the picker can select
 */
function _pushSelectable(out, seen, item) {
  const id = String(item?.id || "").trim();
  if (!id || seen.has(id)) return;
  seen.add(id);
  out.push(item);
}

export function revisedItemsFromDelta(delta) {
  const out = [];
  const seen = new Set();
  for (const row of delta?.revised || []) {
    const live = row && row.live && typeof row.live === "object" ? row.live : {};
    const entry = row && row.entry && typeof row.entry === "object" ? row.entry : {};
    const id = String(live.id || entry.itemId || "").trim();
    if (!id) continue;
    _pushSelectable(out, seen, {
      ...live,
      id,
      name: live.name || entry.name || id,
      kind: live.kind || "file",
    });
  }
  for (const row of delta?.superseded || []) {
    const stale = String(row?.entry?.itemId || row?.live?.id || "").trim();
    const repl = row?.replacement && typeof row.replacement === "object" ? row.replacement : {};
    const id = String(repl.id || repl.itemId || row?.live?.supersededById || "").trim();
    if (!id || id === stale) continue;
    _pushSelectable(out, seen, {
      ...repl,
      id,
      name: String(repl.name || "").trim() || id,
      kind: repl.kind || "file",
    });
  }
  return out;
}

/** Name the file that replaced a superseded pull, so Select revised can tick it. */
export async function nameSupersededReplacements(delta, provider) {
  if (!delta || typeof provider?.getItem !== "function") return delta;
  for (const row of delta.superseded || []) {
    const id = String(row?.live?.supersededById || "").trim();
    if (!id || row.replacement) continue;
    try {
      const item = await provider.getItem(id);
      const got = String(item?.id || item?.itemId || "").trim();
      if (got) row.replacement = item;
    } catch {
      row.replacement = { id, name: "", kind: "file" };
    }
  }
  return delta;
}

/** Tick the rows already on screen. Select revised used to fill the count only. */
export function applyRevisedSelection(selected, items, root) {
  if (!selected || typeof selected.set !== "function") return;
  for (const it of Array.isArray(items) ? items : []) {
    const id = String(it?.id || "").trim();
    if (id) selected.set(id, it);
  }
  if (!root || typeof root.querySelectorAll !== "function") return;
  for (const row of root.querySelectorAll("[data-workspace-item]")) {
    const id = row.getAttribute("data-workspace-item") || "";
    const box = row.querySelector("input.luxon-wsp-check");
    if (box && id) box.checked = selected.has(id);
  }
}

/**
 * Await onPull, keep the overlay until it settles, name a failure.
 * @param {{
 *   items?: object[],
 *   onPull?: (items: object[]) => unknown,
 *   pullBtn?: HTMLButtonElement|null,
 *   statusEl?: HTMLElement|null,
 *   close?: () => void,
 *   pullingLabel?: string,
 *   failLabel?: string,
 *   idleLabel?: string,
 * }} [opts]
 */
function idlePull(pullBtn, opts) {
  if (!pullBtn) return;
  pullBtn.disabled = false;
  pullBtn.textContent = opts.idleLabel || "Pull into AEP AI";
}

export async function runWorkspacePull(opts = {}) {
  const items = Array.isArray(opts.items) ? opts.items : [];
  if (!items.length) return { ok: false, reason: "empty" };
  const pullBtn = opts.pullBtn || null;
  const statusEl = opts.statusEl || null;
  const prefixAtStart = String(opts.getPrefix?.() || "").trim();
  const pulling = prefixAtStart
    ? pullWorkingLine(prefixAtStart, items)
    : String(opts.pullingLabel || "Pulling…");
  clearRecovery(statusEl);
  if (pullBtn) {
    pullBtn.disabled = true;
    pullBtn.textContent = pulling;
  }
  if (statusEl) {
    statusEl.textContent = pulling;
    statusEl.setAttribute("data-workspace-pull-status", "1");
  }
  try {
    if (typeof opts.onPull === "function") {
      await opts.onPull(items);
    }
    clearRecovery(statusEl);
    if (typeof opts.close === "function") opts.close();
    return { ok: true };
  } catch (e) {
    // Field 2026-09-07: the picker used to close on a swallowed failure.
    // Now it stays open and says why (the pool names the folder / status).
    const why = String((e && e.message) || "").trim();
    if ((e?.code === "pull_class" || why.includes("Pull class is")) && statusEl) {
      opts.paintPullClass?.(statusEl, { detail: why, onClose: opts.close });
      idlePull(pullBtn, opts);
      return { ok: false, reason: "pull_class" };
    }
    const now = String(opts.getPrefix?.() || prefixAtStart).trim();
    const sameBid = !prefixAtStart || !now || now === prefixAtStart;
    const unsettled =
      e?.code === "pull_unknown" || e?.code === "pull_running" || e?.code === "pull_conflict";
    const landedOnStart = !sameBid && why.includes("when Pull started");
    if ((unsettled && !sameBid) || landedOnStart) {
      if (statusEl) {
        statusEl.textContent = pullOtherBidLine(prefixAtStart);
        statusEl.setAttribute("data-workspace-pull-status", "other-bid");
      }
      mountSwitchBack(statusEl, opts);
      idlePull(pullBtn, opts);
      if (unsettled) {
        await reconcilePullOperation({
          prefix: prefixAtStart,
          items,
          fetchImpl: opts.fetchImpl,
          resolveAuth: opts.resolveAuth,
          rounds: opts.rounds,
          wait: opts.wait,
        });
      }
      return { ok: false, reason: "other-bid" };
    }
    if (e?.code === "pull_conflict") {
      const named = pullConflictLine(e);
      if (statusEl) {
        statusEl.textContent = named;
        statusEl.setAttribute("data-workspace-pull-status", "conflict");
      }
      if (pullBtn) {
        pullBtn.disabled = false;
        pullBtn.textContent = tr(PULL_AGAIN);
        pullBtn.setAttribute("data-pull-retry", "1");
      }
      const settled = await reconcilePullOperation({
        prefix: prefixAtStart,
        items,
        doc: statusEl?.ownerDocument,
        fetchImpl: opts.fetchImpl,
        resolveAuth: opts.resolveAuth,
        rounds: opts.rounds ?? 4,
        wait: opts.wait,
      });
      const stillHeld = !settled || settled.state === "running" || settled.state === "unknown" || settled.state === "none";
      if (statusEl && settled && !stillHeld) {
        const line = pullOperationLine(settled, { prefix: prefixAtStart, items });
        if (!String(statusEl.textContent || "").includes(line)) {
          statusEl.textContent = `${named} ${line}`;
        }
        statusEl.setAttribute("data-workspace-pull-status", String(settled.state || "conflict"));
      }
      return { ok: false, reason: "conflict" };
    }
    if (e?.code === "pull_unknown" || e?.code === "pull_running") {
      const seed = e.operation || {
        state: e.code === "pull_running" ? "running" : "unknown",
        destination: prefixAtStart,
        source: items,
        support_id: "",
      };
      if (statusEl) {
        statusEl.textContent = pullOperationLine(seed, { prefix: prefixAtStart, items });
        statusEl.setAttribute("data-workspace-pull-status", seed.state === "running" ? "running" : "unknown");
      }
      if (pullBtn) {
        pullBtn.disabled = false;
        pullBtn.textContent = tr(PULL_CHECK);
      }
      const settled = await reconcilePullOperation({
        prefix: prefixAtStart,
        items,
        doc: statusEl?.ownerDocument,
        fetchImpl: opts.fetchImpl,
        resolveAuth: opts.resolveAuth,
        rounds: opts.rounds ?? 8,
        wait: opts.wait,
      });
      if (statusEl && settled) {
        statusEl.textContent = pullOperationLine(settled, { prefix: prefixAtStart, items });
        statusEl.setAttribute("data-workspace-pull-status", String(settled.state || "unknown"));
      }
      if (settled?.state === "completed") {
        clearRecovery(statusEl);
        if (typeof opts.close === "function") opts.close();
        return { ok: true, reconciled: true };
      }
      return { ok: false, reason: String(settled?.state || "unknown") };
    }
    const named =
      why.startsWith("Pull failed") ||
      why.startsWith("Could not pull") ||
      why.startsWith("Server pull") ||
      why.startsWith("Pulled into the bid") ||
      why.startsWith("Pull completion") ||
      why.startsWith("Pull accepted") ||
      why.startsWith("Pull partial") ||
      why.startsWith("Pull complete") ||
      why.startsWith("Pull transferred");
    const fail = why
      ? named
        ? why
        : `Pull failed — ${why}`
      : String(opts.failLabel || "Pull failed — try again, or add From my computer.");
    if (statusEl) {
      statusEl.textContent = tr(fail);
      statusEl.setAttribute("data-workspace-pull-status", "fail");
    }
    if (AUTH_RE.test(why)) {
      mountRecovery(statusEl, PULL_SIGN_IN, "sign-in", () => {
        statusEl?.ownerDocument?.defaultView?.dispatchEvent(new CustomEvent("luxon:request-sign-in"));
      });
    } else if (ACCESS_RE.test(why) || e?.code === "pull_no_bind") {
      mountRecovery(statusEl, PULL_BIND, "bind", () => {
        import("../event_bus.js").then(({ publish }) => {
          publish("request:open_panel", { id: "bid_upload", route: "sharepoint" });
        });
      });
    }
    idlePull(pullBtn, opts);
    return { ok: false, reason: "fail" };
  }
}

/**
 * Paint the changes-since-last-pull banner + Select revised (human Pull).
 * @param {HTMLElement} deltaEl
 * @param {object} delta
 * @param {{
 *   document?: Document,
 *   onDismiss?: () => void,
 *   onSelectRevised?: (items: object[]) => void,
 *   selectLabel?: string,
 *   title?: string,
 * }} [opts]
 */
export function paintDeltaBanner(deltaEl, delta, opts = {}) {
  if (!deltaEl) return;
  const doc = opts.document || deltaEl.ownerDocument || document;
  const changed = delta && Number(delta.changedCount) > 0;
  const unknownCount = delta ? Number(delta.unknownCount) || 0 : 0;
  if (!changed && !unknownCount) {
    deltaEl.style.display = "none";
    deltaEl.textContent = "";
    return;
  }
  deltaEl.textContent = "";
  const head = doc.createElement("div");
  head.className = "luxon-wsp-delta__head";
  const title = doc.createElement("span");
  title.textContent = opts.title || "Changes since your last pull";
  const count = doc.createElement("span");
  count.className = "luxon-wsp-delta__count";
  count.setAttribute("data-delta-count", String(delta.changedCount || 0));
  count.setAttribute("data-delta-unknown", String(unknownCount));
  const changedText = `${delta.changedCount || 0} file${delta.changedCount === 1 ? "" : "s"}`;
  count.textContent = unknownCount
    ? `${changedText} · ${unknownCount} could not be read`
    : changedText;
  const spacer = doc.createElement("span");
  spacer.className = "luxon-wsp-delta__spacer";
  const dismiss = doc.createElement("button");
  dismiss.type = "button";
  dismiss.className = "luxon-wsp-delta__dismiss";
  dismiss.setAttribute("data-workspace-delta-dismiss", "1");
  dismiss.textContent = "Dismiss";
  dismiss.addEventListener("click", () => {
    try {
      opts.onDismiss?.();
    } catch {
      /* dismiss is best-effort */
    }
    deltaEl.style.display = "none";
    deltaEl.textContent = "";
  });
  head.append(title, count, spacer, dismiss);

  const ul = doc.createElement("ul");
  ul.className = "luxon-wsp-delta__list";
  const addRow = (item, kind, tag) => {
    const li = doc.createElement("li");
    li.className = "luxon-wsp-delta__row";
    li.setAttribute("data-delta-row", kind);
    const name = doc.createElement("b");
    name.textContent = (item.entry && item.entry.name) || item.entry.itemId;
    const t = doc.createElement("span");
    t.className = "luxon-wsp-delta__tag";
    t.textContent = ` — ${tag}`;
    li.append(name, t);
    ul.appendChild(li);
  };
  for (const it of delta.superseded || []) {
    const replName = String(it?.replacement?.name || "").trim();
    addRow(
      it,
      "superseded",
      replName ? `now replaced by ${replName}` : "now replaced by a newer revision",
    );
  }
  for (const it of delta.revised || []) {
    addRow(
      it,
      "revised",
      `newer revision in SharePoint${it.live && it.live.revisionTag ? ` (${it.live.revisionTag})` : ""}`,
    );
  }
  for (const it of delta.removed || []) {
    addRow(it, "removed", "removed from SharePoint");
  }
  for (const it of delta.unknown || []) {
    addRow(it, "unknown", "could not be read this time (throttled or offline) — not removed");
  }

  const revised = revisedItemsFromDelta(delta);
  if (revised.length && typeof opts.onSelectRevised === "function") {
    const cta = doc.createElement("button");
    cta.type = "button";
    cta.className = "luxon-wsp-btn luxon-wsp-btn--ghost luxon-wsp-btn--tiny";
    cta.setAttribute("data-workspace-delta-select", "1");
    cta.textContent = opts.selectLabel || "Select revised →";
    cta.addEventListener("click", () => {
      try {
        opts.onSelectRevised(revised);
      } catch {
        /* selection is best-effort */
      }
    });
    deltaEl.append(head, ul, cta);
  } else {
    deltaEl.append(head, ul);
  }
  deltaEl.style.display = "flex";
}

