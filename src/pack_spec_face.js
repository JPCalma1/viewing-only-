/**
 * Phase 37 V11 — an issued pack's compiled specification on the pack view
 * (GET /v1/deliverables/{id}/spec; KICK_ASS_DESIGN M5). Each row shows its vendor-agnostic
 * test standard and its truth when issued — before this they lived only in the CSV.
 * A reading: nothing here approves or changes the pack.
 */
import { tr } from "./i18n.js";
import { connectPathwayButton, pathwayButton } from "./pathway_button.js";

const LABELS = {
  mark: "Mark", parameter: "Parameter", value: "Value", unit: "Unit",
  test_standard: "Test standard", truth_state: "Truth", status: "Status", decided_by: "Decided by",
};

/** Paint the spec table (or its honest absence) into host. */
export function paintPackSpec(host, spec, doc = document) {
  host.replaceChildren();
  if (!spec || spec.state !== "read") {
    const say = doc.createElement("div");
    say.className = "vlink-why";
    say.textContent = spec?.say ? tr(spec.say) : tr("This pack carries no specification schedule.");
    host.appendChild(say);
    return host;
  }
  const cols = Array.isArray(spec.columns) ? spec.columns : Object.keys(LABELS);
  const table = doc.createElement("table");
  table.className = "pack-spec-table";
  const head = doc.createElement("tr");
  for (const c of cols) {
    const th = doc.createElement("th");
    th.textContent = tr(LABELS[c] || c);
    head.appendChild(th);
  }
  table.appendChild(head);
  for (const row of spec.rows || []) {
    const tr_ = doc.createElement("tr");
    for (const c of cols) {
      const td = doc.createElement("td");
      td.textContent = String(row?.[c] ?? "") || (c === "test_standard" ? tr("basis unread") : "");
      tr_.appendChild(td);
    }
    table.appendChild(tr_);
  }
  host.appendChild(table);
  if (Number(spec.total) > Number(spec.shown)) {
    const more = doc.createElement("div");
    more.className = "vlink-why";
    more.textContent = tr("Showing {shown} of {total} rows — the full list is in the pack's CSV.")
      .replace("{shown}", String(spec.shown)).replace("{total}", String(spec.total));
    host.appendChild(more);
  }
  return host;
}

/**
 * A "Show spec" button for one pack row; the table opens beneath the actions on click.
 * @param {object} d the deliverable row
 * @param {string} prefix the bid
 * @param {(path: string) => Promise<object>} fetchJson resolves JSON or throws with the reason
 */
export function packSpecButton(d, prefix, fetchJson) {
  const box = document.createElement("div");
  box.className = "pack-spec";
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "panel-quick-btn";
  btn.textContent = tr("Show spec");
  const host = document.createElement("div");
  const say = (text) => {
    const line = document.createElement("div");
    line.className = "vlink-why";
    line.textContent = text;
    host.replaceChildren(line);
    return line;
  };
  const read = async () => {
    say(tr("Reading the pack's specification…"));
    try {
      const id = encodeURIComponent(String(d?.deliverable_id || ""));
      paintPackSpec(host, await fetchJson(`/v1/deliverables/${id}/spec?prefix=${encodeURIComponent(prefix)}`));
    } catch (error) {
      paintSpecFailure(host, say, error, prefix, read);
    }
  };
  btn.addEventListener("click", () => {
    if (host.childElementCount) {
      host.replaceChildren();
      return;
    }
    void read();
  });
  box.append(btn, host);
  return box;
}

/** W16: a failed read in plain words (never the path, HTTP code or JSON) plus the door that fixes it. */
function paintSpecFailure(host, say, error, prefix, retry) {
  const status = Number(error?.status) || 0;
  if (status === 404) {
    say(tr("This pack is no longer on record — refresh Deliverables."));
    host.appendChild(pathwayButton("Open Deliverables →", { id: "withdraw", prefix }));
    return;
  }
  if (status === 401 || status === 403) {
    say(tr("Your session cannot read this pack — sign in again, then show the spec."));
    host.appendChild(connectPathwayButton({ primary: false }));
    return;
  }
  const detail = typeof error?.responseBody?.detail === "string" ? error.responseBody.detail : "";
  say(`${tr("Specification unread:")} ${detail || tr("the gateway refused the read")}`);
  const again = document.createElement("button");
  again.type = "button";
  again.className = "panel-quick-btn";
  again.textContent = tr("Try again");
  again.addEventListener("click", () => void retry());
  host.appendChild(again);
}

export default { packSpecButton, paintPackSpec };
