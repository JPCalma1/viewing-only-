/**
 * Decision-tree trace view (FP-4 / RL-2) — render the lineage around a decision
 * entry: ancestors (what led here) above, the entry itself in the middle, and
 * descendants (what it spawned) below. Pure (trace data → DOM); the fetch lives
 * in the panel. Each node names its kind + state and, where present, the loop
 * step that spawned it (`triggered_by`) — so "this suggestion → this decision →
 * what it spawned" is finally visible. Clicking a linked node calls
 * `onOpen(entryId)`.
 *
 * Fail-open: a null / lineage-less trace renders a quiet "no linked decisions"
 * line, never a throw.
 */

const STATE_COLOUR = Object.freeze({
  committed: "var(--lux-go, #5ec06d)",
  validated: "var(--lux-go, #5ec06d)",
  proposed: "var(--lux-move, #4a90e2)",
  open: "var(--lux-move, #4a90e2)",
  rejected: "var(--lux-text-muted, #9aa1ad)",
  superseded: "var(--lux-text-muted, #9aa1ad)",
});

function shortId(id) {
  const s = String(id || "");
  return s.length > 14 ? `${s.slice(0, 14)}…` : s || "—";
}

/** True when the trace has any ancestor or descendant (worth rendering). */
export function traceHasLineage(trace) {
  if (!trace || typeof trace !== "object") return false;
  const a = Array.isArray(trace.ancestors) ? trace.ancestors : [];
  const d = Array.isArray(trace.descendants) ? trace.descendants : [];
  return a.length > 0 || d.length > 0;
}

function nodeEl(n, { current = false, onOpen } = {}) {
  const node = n && typeof n === "object" ? n : {};
  const id = String(node.entry_id || "");
  const clickable = !current && typeof onOpen === "function" && !!id;
  const el = document.createElement(clickable ? "button" : "div");
  if (clickable) {
    el.type = "button";
    el.addEventListener("click", () => onOpen(id));
  }
  el.className = current ? "ds-trace-node ds-trace-node--current" : "ds-trace-node";
  el.dataset.entryId = id;
  const colour = STATE_COLOUR[String(node.state || "").toLowerCase()] || "var(--lux-text-muted, #9aa1ad)";
  el.setAttribute(
    "style",
    [
      "display:flex",
      "align-items:center",
      "gap:8px",
      "width:100%",
      "padding:4px 8px",
      "border-radius:var(--lux-r-ctl, 6px)",
      `border:1px solid ${current ? colour : "var(--lux-border, #3a3f48)"}`,
      current ? "background:var(--lux-surface-raised, #1f232b)" : "background:transparent",
      "color:var(--lux-text, #d7dae0)",
      "font-size:var(--lux-fs-xs, 0.8rem)",
      clickable ? "cursor:pointer" : "cursor:default",
      "text-align:left",
    ].join(";"),
  );
  const dot = document.createElement("span");
  dot.setAttribute("style", `width:7px;height:7px;border-radius:50%;background:${colour};flex:0 0 auto`);
  el.appendChild(dot);
  const kind = document.createElement("span");
  kind.textContent = String(node.entry_kind || "decision");
  kind.style.fontWeight = "600";
  el.appendChild(kind);
  const meta = document.createElement("span");
  meta.textContent = `${String(node.state || "—")} · ${shortId(id)}`;
  meta.setAttribute("style", "color:var(--lux-text-muted, #9aa1ad)");
  el.appendChild(meta);
  if (node.triggered_by) {
    const trig = document.createElement("span");
    trig.textContent = `↳ ${node.triggered_by}`;
    trig.setAttribute("style", "color:var(--lux-move, #6aa0ff);margin-left:auto");
    el.appendChild(trig);
  }
  return el;
}

function connector() {
  const c = document.createElement("div");
  c.textContent = "↓";
  c.setAttribute(
    "style",
    "color:var(--lux-text-muted, #9aa1ad);font-size:var(--lux-fs-xs, 0.8rem);line-height:1;padding:1px 0 1px 12px",
  );
  return c;
}

/**
 * Render the decision tree around an entry.
 * @param {object} trace  `{ entry, ancestors: [...], descendants: [...] }`
 * @param {{ onOpen?: (entryId: string) => void }} [opts]
 * @returns {HTMLElement}
 */
export function renderTrace(trace, opts = {}) {
  const root = document.createElement("div");
  root.className = "ds-trace";
  root.setAttribute("style", "display:flex;flex-direction:column;gap:3px;margin-top:6px");

  const heading = document.createElement("div");
  heading.className = "ds-trace-heading";
  heading.textContent = "Decision tree";
  heading.setAttribute(
    "style",
    "font-size:var(--lux-fs-xs, 0.8rem);color:var(--lux-text-muted, #9aa1ad);font-weight:600",
  );
  root.appendChild(heading);

  const t = trace && typeof trace === "object" ? trace : {};
  if (!traceHasLineage(t)) {
    const none = document.createElement("div");
    none.dataset.role = "no-lineage";
    none.textContent = "No linked decisions yet.";
    none.setAttribute("style", "color:var(--lux-text-muted, #9aa1ad);font-size:var(--lux-fs-xs, 0.8rem)");
    root.appendChild(none);
    return root;
  }

  const ancestors = Array.isArray(t.ancestors) ? t.ancestors : [];
  const descendants = Array.isArray(t.descendants) ? t.descendants : [];

  // The endpoint walks `parent` UPWARD, so ancestors[last] is the deepest root.
  // Render reversed: root at the top, immediate parent nearest the entry.
  [...ancestors].reverse().forEach((n) => {
    root.appendChild(nodeEl(n, { onOpen: opts.onOpen }));
    root.appendChild(connector());
  });
  root.appendChild(nodeEl(t.entry || {}, { current: true }));
  descendants.forEach((n) => {
    root.appendChild(connector());
    root.appendChild(nodeEl(n, { onOpen: opts.onOpen }));
  });
  return root;
}
