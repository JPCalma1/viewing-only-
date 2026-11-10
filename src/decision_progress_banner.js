import { fffEntryCounts, openEntryIds } from "./decision_space_fff_header.js";
import { firstDecisionEntryId } from "./tuesday_rail_decide.js";
import { tr } from "./i18n.js";

export function decisionProgressStatus(verb, entries, said) {
  const counts = fffEntryCounts(entries);
  const open = openEntryIds(entries).length;
  // V5 — Go (no open rows AND ≥1 validated) pre-selects the validated pack in
  // Deliverables; a decided-but-unvalidated set gets the plain open instead.
  const pathways = open
    ? []
    : counts.validated >= 1
      ? [[tr("Open Deliverables to Issue Pack →"), { id: "withdraw", issueValidatedPack: true }]]
      : [[tr("Open Deliverables to Issue Pack →"), { id: "withdraw" }]];

  if (open) {
    const lead = verb === "validate"
      ? `✓ ${tr("Row validated")}`
      : verb === "reject"
        ? `✓ ${tr("Row rejected")}`
        : `✓ ${said || tr("Row validated")}`;
    const note = said && verb !== "validate_batch" ? ` ${said}` : "";
    return {
      text: `${lead} (${counts.validated}/${counts.total}). ${tr("Next")}: ${open} ${tr("open rows remaining — moved focus to the next open row below.")}${note}`,
      done: false,
      pathways,
    };
  }

  if (counts.validated === counts.total) {
    return {
      text: tr("All {n} rows validated — the Release Gate has no open rows left. Next: Open Deliverables to Issue Pack.")
        .replace("{n}", String(counts.total)),
      done: true,
      pathways,
    };
  }

  const rejected = (Array.isArray(entries) ? entries : []).filter(
    (entry) => String(entry?.state || "").trim().toLowerCase() === "rejected",
  ).length;
  return {
    text: tr("All {n} rows decided ({v} validated · {r} rejected) — the Release Gate has no open rows left. Next: Open Deliverables to Issue Pack.")
      .replace("{n}", String(counts.total))
      .replace("{v}", String(counts.validated))
      .replace("{r}", String(rejected)),
    done: true,
    pathways,
  };
}

export function focusNextOpenRow(panelEl) {
  if (!panelEl) return false;
  const id = firstDecisionEntryId(panelEl);
  if (id) {
    const wrap = [...panelEl.querySelectorAll("[data-decision-entry]")].find(
      (row) => row.getAttribute("data-decision-entry") === id,
    );
    const head = wrap?.querySelector(".po-order-head");
    if (head) {
      head.scrollIntoView?.({ block: "center" });
      head.focus();
      return true;
    }
  }
  const pathway = panelEl.querySelector(".step-dec-status [data-pathway]");
  if (!pathway) return false;
  pathway.focus();
  return true;
}

export function announceDecisionProgress({ panelEl, entries, verb, said, setStatus } = {}) {
  const status = decisionProgressStatus(verb, entries, said);
  setStatus?.(status.text, "ok", status.pathways);
  focusNextOpenRow(panelEl);
  return status;
}
