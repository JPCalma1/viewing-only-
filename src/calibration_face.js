/**
 * Calibrated confidence face (TARGET_STATE P8 · SPF-2).
 *
 * Tech Console counts: interpreter × F · n decided · n agreed · expected ·
 * observed. A bucket with n_decided < 30 is ◌ unscored — never a percent.
 * Counts only; never a name; never a score on a person.
 */

import { tr } from "./i18n.js";
import { portalHref } from "./tech_console_host.js";

export const CALIBRATION_EMPTY_LINE =
  "No decided rows yet — calibration begins when humans Validate or Reject.";

export const CALIBRATION_UNREAD_LINE =
  "Could not read calibration — sign in. This is not an empty bid.";

export const STAGED_UNTIL = 30;

function _ratio(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  return n.toFixed(2);
}

function _el(tag, opts = {}, kids = []) {
  const node = document.createElement(tag);
  if (opts.text != null) node.textContent = opts.text;
  if (opts.cls) node.className = opts.cls;
  if (opts.href) node.href = opts.href;
  if (opts["aria-label"]) node.setAttribute("aria-label", opts["aria-label"]);
  for (const c of kids) {
    if (c) node.appendChild(c);
  }
  return node;
}

/** One counts line. Staged → unscored. Never a percent. */
export function calibrationBucketLine(bucket) {
  const b = bucket && typeof bucket === "object" ? bucket : {};
  const interpreter = String(b.interpreter || "").trim() || "—";
  const f = String(b.f || "unread").trim() || "unread";
  const n = Number(b.n_decided) || 0;
  const head = `${interpreter} · ${f}`;
  if (b.staged || n < STAGED_UNTIL) {
    return tr("{head} — ◌ unscored — {n} decided, {need} needed")
      .replace("{head}", head)
      .replace("{n}", String(n))
      .replace("{need}", String(STAGED_UNTIL));
  }
  return tr("{head} — {n} decided · {agreed} agreed · expected {expected} · observed {observed}")
    .replace("{head}", head)
    .replace("{n}", String(n))
    .replace("{agreed}", String(Number(b.n_agreed) || 0))
    .replace("{expected}", _ratio(b.expected))
    .replace("{observed}", _ratio(b.observed));
}

export function prefixFromSearch(search) {
  const raw = search == null && typeof location !== "undefined" ? location.search : search;
  try {
    return String(new URLSearchParams(String(raw || "")).get("prefix") || "").trim().replace(/^\/+|\/+$/g, "");
  } catch {
    return "";
  }
}

export function renderCalibrationCard(payload, opts = {}) {
  const prefix = String(opts.prefix || "").trim();
  const card = _el("section", { cls: "tc-card", "aria-label": tr("Calibrated confidence") }, [
    _el("h2", { text: tr("Calibrated confidence") }),
  ]);
  card.setAttribute("data-calibration-face", "1");
  if (payload && payload.unread) {
    if (prefix) card.appendChild(_el("p", { cls: "tc-note", text: prefix }));
    card.appendChild(_el("p", { cls: "tc-warn", text: tr(CALIBRATION_UNREAD_LINE) }));
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = tr("Sign in");
    btn.setAttribute("aria-label", tr("Sign in"));
    if (typeof opts.onSignIn === "function") btn.addEventListener("click", () => opts.onSignIn());
    card.appendChild(btn);
    return card;
  }
  if (payload && payload.disabled) {
    card.appendChild(
      _el("p", {
        cls: "tc-warn",
        text: tr("Calibration is off because decisions are turned off for this site ({detail}). Ask your admin.")
          .replace("{detail}", String(payload.detail || "disabled")),
      }),
    );
    return card;
  }
  const prefixes = Array.isArray(payload?.prefixes) ? payload.prefixes : null;
  if (prefixes) {
    const scored = prefixes.filter((row) => Array.isArray(row?.buckets) && row.buckets.length);
    if (!scored.length) {
      card.appendChild(_el("p", { cls: "tc-note", text: `${prefixes.length} · ${tr(CALIBRATION_EMPTY_LINE)}` }));
      return card;
    }
    for (const row of scored) {
      const kp = String(row.key_prefix || "").trim();
      if (kp) card.appendChild(_el("p", { cls: "tc-note", text: kp }));
      for (const bucket of row.buckets) {
        card.appendChild(_el("div", { cls: "tc-row" }, [
          _el("span", { text: calibrationBucketLine(bucket) }),
        ]));
      }
    }
    return card;
  }
  if (!prefix) {
    card.appendChild(
      _el("p", {
        cls: "tc-note",
        text: tr("No bid prefix — paste a Spaces prefix or add ?prefix= on this URL. Open a bid on the portal if you do not have one."),
      }),
    );
    card.appendChild(_el("a", { href: portalHref(), text: tr("← Back to the portal") }));
    return card;
  }
  card.appendChild(_el("p", { cls: "tc-note", text: prefix }));
  const buckets = Array.isArray(payload?.buckets) ? payload.buckets : [];
  if (!buckets.length) {
    const open = payload && payload.open;
    const openN = Number(open && open.n);
    const names = Array.isArray(open && open.interpreters)
      ? open.interpreters.filter((name) => typeof name === "string" && name)
      : [];
    const empty = tr(CALIBRATION_EMPTY_LINE);
    const openLine = openN > 0
      ? (names.length ? `${openN} · ${names.join(" · ")} — ${empty}` : `${openN} — ${empty}`)
      : empty;
    card.appendChild(_el("p", { cls: "tc-note", text: openLine }));
    return card;
  }
  for (const bucket of buckets) {
    card.appendChild(_el("div", { cls: "tc-row" }, [
      _el("span", { text: calibrationBucketLine(bucket) }),
    ]));
  }
  return card;
}
