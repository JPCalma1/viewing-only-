/**
 * Intent reading inside the open unapproved review.
 * A late response for another run does not replace the reading on screen.
 * sessionStorage is not part of this result.
 */

import { pathwayButton } from "./pathway_button.js";
import { parseBidPrefixForViewer } from "./versions_bid_helpers.js";
import { tr } from "./i18n.js";

import { appendLibraryCases } from "./engineering_library_case_face.js";

const LEGACY = "_legacy";

/**
 * A flat project lists one synthetic bid. The opened review still names its own bid.
 * A named selection must match that bid exactly. The project root is not a case scan.
 * @param {string} listed
 * @param {string} pinnedPrefix
 */
export function pinnedBidOnListedProject(listed, pinnedPrefix) {
  const root = String(listed || "").replace(/\/+$/, "");
  const child = String(pinnedPrefix || "").replace(/\/+$/, "");
  if (!root || !child) return false;
  if (root === child) return true;
  if (!child.startsWith(`${root}/`)) return false;
  const extra = child.slice(root.length + 1).split("/").filter(Boolean);
  return extra.length === 1 && extra[0] !== LEGACY;
}

/**
 * @param {HTMLElement} parent
 * @param {string} text
 * @returns {HTMLParagraphElement}
 */
function line(parent, text) {
  const node = document.createElement("p");
  node.textContent = text;
  parent.append(node);
  return node;
}

/**
 * @param {Record<string, any>} row
 * @returns {HTMLElement}
 */
function findingNode(row) {
  const art = document.createElement("article");
  art.dataset.intentSubject = String(row?.instance_id || "");
  art.dataset.intentVerdict = String(row?.verdict || "");
  if (row?.missing_intent) art.dataset.intentMissing = "1";
  line(art, String(row?.instance_id || ""));
  const recorded = row?.missing_intent
    ? tr("missing intent")
    : String(row?.recorded_intent || "");
  line(art, recorded);
  if (row?.recorded_requirement) line(art, String(row.recorded_requirement));
  if (row?.observed_evidence) line(art, String(row.observed_evidence));
  const observedIntent = Array.isArray(row?.observed_intent) ? row.observed_intent.join(", ") : "";
  if (observedIntent) line(art, observedIntent);
  const source = [row?.source_key, row?.source_revision].filter(Boolean).join(" · ");
  if (source) line(art, source);
  if (row?.reason) line(art, String(row.reason));
  if (row?.evidence_role === "repeated_requirement" && row?.verdict === "matches") {
    line(
      art,
      tr(
        "The published artifact repeats this requirement. That is not evidence that fabrication or installation achieved it.",
      ),
    );
  }
  if (row?.evidence_role === "measured" || row?.evidence_role === "calculated") {
    line(art, tr("A measured or calculated result is not engineering approval."));
  }
  const action = row?.action || {};
  art.append(pathwayButton(String(action.label || "Open Decision Space"), { id: String(action.panel || "decision_space") }));
  return art;
}

/**
 * @param {HTMLElement|null|undefined} host
 * @param {Record<string, any>|null|undefined} reading
 */
export function paintIntentReading(host, reading, options = {}) {
  if (!host) return;
  host.replaceChildren();
  const body = reading && typeof reading === "object" ? reading : {};
  const supported = Array.isArray(body.supported) ? body.supported : [];
  const conflicts = Array.isArray(body.conflicts) ? body.conflicts : [];
  const unknowns = Array.isArray(body.unknowns) ? body.unknowns : [];
  const gaps = Array.isArray(body.gaps) ? body.gaps : [];
  const status = String(body.reading_status || "incomplete");
  host.hidden = false;
  host.dataset.intentStatus = status;
  const title = document.createElement("h5");
  title.textContent = tr("Intent on this snapshot");
  host.append(title);
  if (gaps.length) {
    const gap = document.createElement("p");
    gap.dataset.intentGaps = "1";
    gap.textContent = gaps
      .map((item) => [item?.code, item?.reference].filter(Boolean).join(" "))
      .join("; ");
    host.append(gap);
  }
  if (options.pin?.run) line(host, `${tr("Snapshot basis")}: ${options.pin.prefix} · ${options.pin.run}`);
  appendLibraryCases(host, body.library, options);
  if (!supported.length && !conflicts.length && !unknowns.length) {
    const empty = document.createElement("p");
    empty.dataset.intentEmpty = "1";
    empty.textContent = tr(
      "No compared subject on this snapshot. This is not a successful review.",
    );
    host.append(empty);
    return;
  }
  const groups = [
    ["supported", "Supported comparisons", supported],
    ["conflicts", "Conflicts", conflicts],
    ["unknowns", "Unknown", unknowns],
  ];
  for (const [kind, label, rows] of groups) {
    if (!rows.length) continue;
    const section = document.createElement("section");
    section.dataset.intentGroup = kind;
    const heading = document.createElement("h5");
    heading.textContent = tr(label);
    section.append(heading);
    if (kind === "supported") {
      const note = document.createElement("p");
      note.dataset.intentAgreement = "claim";
      note.textContent = tr(
        "Recorded intent agrees with the published claim. This is not engineering approval.",
      );
      section.append(note);
    }
    // Field 2026-10-14 (a field user): every component without a recorded intent was its own row with its
    // own "Open Decision Space" button, which read as many failures. Three or more fold into one line.
    const missing = rows.filter((row) => row?.missing_intent);
    const shown = missing.length >= 3 ? rows.filter((row) => !row?.missing_intent) : rows;
    for (const row of shown) section.append(findingNode(row));
    if (shown !== rows) {
      const fold = document.createElement("details");
      fold.dataset.intentMissingFold = String(missing.length);
      const head = document.createElement("summary");
      head.textContent = tr("{n} components have no recorded intent").replace("{n}", String(missing.length));
      fold.append(head);
      for (const row of missing) line(fold, String(row?.instance_id || ""));
      fold.append(pathwayButton(tr("Open Decision Space"), { id: "decision_space" }));
      section.append(fold);
    }
    host.append(section);
  }
}

/** A component link must never silently show a different case or mark match. */
export function readingForPinnedCase(reading, pin) {
  if (!pin?.case_id && !pin?.instance_id) return reading;
  const selected = (reading?.library?.cases || []).filter((item) =>
    (!pin.case_id || item.case_id === pin.case_id) &&
    (!pin.instance_id || item.identity?.instance_id === pin.instance_id) &&
    item.context?.key_prefix === pin.prefix && item.context?.run_id === pin.run,
  );
  if (!selected.length) return {
    reading_status: "incomplete", supported: [], conflicts: [], unknowns: [],
    gaps: [{ code: "case_not_on_snapshot", reference: pin.case_id || pin.instance_id }],
  };
  const instances = new Set(selected.map((item) => item.identity?.instance_id));
  const result = { ...reading, library: { ...reading.library, cases: selected } };
  for (const group of ["supported", "conflicts", "unknowns"]) result[group] = (reading[group] || []).filter((row) => instances.has(row.instance_id));
  return result;
}

function renderedPinMatches(host, pin) {
  return !host.hidden && host.dataset.intentPrefix === pin.prefix && host.dataset.intentRun === pin.run &&
    host.dataset.intentCase === String(pin.case_id || "") &&
    host.dataset.intentInstance === String(pin.instance_id || "") &&
    host.dataset.intentInvocation === String(pin.invocation_id || "");
}

function caseInteraction(host, pin) {
  if (!renderedPinMatches(host, pin)) return { open: new Set(), focus: "" };
  const focused = document.activeElement;
  const focus = focused?.tagName === "SUMMARY" && host.contains(focused) &&
    focused.parentElement?.matches("[data-library-case]") ? focused.parentElement.dataset.libraryCase : "";
  const open = new Set([...host.querySelectorAll("[data-library-case][open]")]
    .map((item) => item.dataset.libraryCase).filter(Boolean));
  return { open, focus };
}

function restoreCaseInteraction(host, interaction) {
  for (const item of host.querySelectorAll("[data-library-case]")) {
    const id = item.dataset.libraryCase;
    if (id && interaction.open.has(id)) item.open = true;
    if (id && id === interaction.focus) item.querySelector(":scope > summary")?.focus({ preventScroll: true });
  }
}

/**
 * @param {{
 *   host: HTMLElement|null,
 *   getPinned: () => { prefix?: string, run?: string }|null,
 *   listedPrefix: () => string,
 *   fetchReading: (project: string, bid: string, run: string) => Promise<Record<string, any>>,
 * }} opts
 */
export function createIntentReviewController(opts) {
  let epoch = 0;

  function clear() {
    if (!opts.host) return;
    opts.host.hidden = true;
    opts.host.replaceChildren();
    delete opts.host.dataset.intentStatus;
  }

  return {
    cancel() {
      epoch += 1;
      clear();
    },
    async refresh() {
      const token = ++epoch;
      const pinned = opts.getPinned();
      const listed = String(opts.listedPrefix() || "");
      const run = String(pinned?.run || "");
      const prefix = String(pinned?.prefix || "");
      if (!opts.host || !run || !prefix || !pinnedBidOnListedProject(listed, prefix)) {
        if (token === epoch) clear();
        return;
      }
      const slugs = parseBidPrefixForViewer(prefix);
      if (!slugs?.project || !slugs.bid || slugs.bid === LEGACY) {
        if (token === epoch) clear();
        return;
      }
      // Protect the clicked action before its dynamic module has mounted, too.
      const developing = () => renderedPinMatches(opts.host, pinned) &&
        opts.host.querySelector("[data-method-generation-pending], [data-method-generation]");
      if (developing()) return;
      let reading;
      try {
        reading = await opts.fetchReading(slugs.project, slugs.bid, run);
      } catch (err) {
        reading = {
          reading_status: "incomplete",
          gaps: [{ code: "unread", reference: String(err?.message || err || "") }],
          supported: [],
          conflicts: [],
          unknowns: [],
        };
      }
      if (token !== epoch) return;
      const again = opts.getPinned();
      if (!again || String(again.run || "") !== run || String(again.prefix || "") !== prefix) return;
      if (["case_id", "instance_id", "invocation_id"].some((key) => again[key] !== pinned[key])) return;
      if (!pinnedBidOnListedProject(String(opts.listedPrefix() || ""), prefix)) return;
      if (developing()) return;
      // Capture after the read so interactions made while it was pending survive.
      const interaction = caseInteraction(opts.host, pinned);
      const isCurrent = () => {
        const now = opts.getPinned();
        return !opts.host.hidden && now?.prefix === prefix && now?.run === run &&
          ["case_id", "instance_id", "invocation_id"].every((key) => now[key] === pinned[key]) &&
          pinnedBidOnListedProject(opts.listedPrefix(), prefix);
      };
      paintIntentReading(opts.host, readingForPinnedCase(reading, pinned), {
        pin: pinned, receipt_id: pinned.invocation_id, isCurrent,
      });
      restoreCaseInteraction(opts.host, interaction);
      opts.host.dataset.intentPrefix = prefix;
      opts.host.dataset.intentRun = run;
      opts.host.dataset.intentCase = String(pinned.case_id || "");
      opts.host.dataset.intentInstance = String(pinned.instance_id || "");
      opts.host.dataset.intentInvocation = String(pinned.invocation_id || "");
    },
  };
}
