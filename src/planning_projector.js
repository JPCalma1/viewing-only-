/**
 * Read-only Planning projector — consumes GET /v1/planning/fleet only.
 * Never Approves. Every row pathways to www.
 */

import { mountCheckLibrary } from "./feed_revision_face.js";
import { tr } from "./i18n.js";
import { fetchPlanningFleet } from "./planning_client.js";
import { portalHref } from "./planning_host.js";
import { ensurePlanningProjectorStyles } from "./planning_projector_styles.js";
import { asOfLabel, attachFleetPulses, fedByBasis, fedByLabel, turnBasis, turnLabel, turnsSummaryLine } from "./fleet_read_face.js";

export const PLANNING_PROJECTOR_ID = "luxon-planning-projector";

function el(tag, opts = {}, kids = []) {
  const node = document.createElement(tag);
  if (opts.text != null) node.textContent = opts.text;
  if (opts.cls) node.className = opts.cls;
  if (opts.href) node.href = opts.href;
  if (opts.type) node.type = opts.type;
  for (const k of ["role", "aria-live", "target", "rel"]) {
    if (opts[k] != null) node.setAttribute(k, opts[k]);
  }
  for (const c of kids) {
    if (c) node.appendChild(c);
  }
  return node;
}

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

export function blockerLabel(row) {
  const b = row && row.first_blocker;
  if (!b || typeof b !== "object") return tr("Quiet");
  const rung = String(b.rung_id || "").trim() || "—";
  const state = String(b.state || "").trim();
  return state ? `${rung} · ${state}` : rung;
}

function stat(label, value) {
  return el("div", { cls: "pp-stat" }, [
    el("span", { text: label }),
    el("strong", { text: String(value) }),
  ]);
}

function table(headers, rows) {
  const t = el("table", { cls: "pp-table" });
  const head = el("thead");
  const hr = el("tr");
  for (const h of headers) hr.appendChild(el("th", { text: h }));
  head.appendChild(hr);
  t.appendChild(head);
  const body = el("tbody");
  for (const cells of rows) {
    const trEl = el("tr");
    for (const c of cells) {
      const td = el("td");
      if (c && c.nodeType) td.appendChild(c);
      else td.textContent = c == null ? "" : String(c);
      trEl.appendChild(td);
    }
    body.appendChild(trEl);
  }
  t.appendChild(body);
  return t;
}

export function renderPlanningProjector(host, payload, { onSignIn, account, onRefetch } = {}) {
  if (!host) return host;
  host.replaceChildren();
  const data = payload && typeof payload === "object" ? payload : {};
  const totals = data.totals && typeof data.totals === "object" ? data.totals : {};
  const fleet = Array.isArray(data.fleet) ? data.fleet : [];
  const materials = Array.isArray(data.materials) ? data.materials : [];
  const load = Array.isArray(data.factory_load) ? data.factory_load : [];
  const contention = Array.isArray(data.contention) ? data.contention : [];
  const absent = data.absent && typeof data.absent === "object" ? data.absent : {};

  host.appendChild(el("p", { cls: "pp-kicker", text: tr("Planning data service") }));
  host.appendChild(el("h1", { cls: "pp-title", text: tr("Read-only fleet") }));
  host.appendChild(
    el("p", {
      cls: "pp-lead",
      text: tr(
        "Consolidated views across your projects. Sequence proposes; Issue disposes. Writes and Approve stay on www.",
      ),
    }),
  );

  const actions = el("div", { cls: "pp-actions" });
  const www = el("a", {
    cls: "pp-btn",
    href: portalHref(),
    text: tr("Open on www.mdcc.online →"),
    target: "_blank",
    rel: "noopener noreferrer",
  });
  actions.appendChild(www);
  if (!account && typeof onSignIn === "function") {
    const btn = el("button", { cls: "pp-btn pp-btn--ghost", type: "button", text: tr("Sign in with Microsoft") });
    btn.addEventListener("click", () => {
      try {
        onSignIn();
      } catch {
        /* ignore */
      }
    });
    actions.appendChild(btn);
  }
  host.appendChild(actions);

  const msg = el("p", {
    cls: "pp-why pp-status",
    role: "status",
    "aria-live": "polite",
    text: data.note ? String(data.note) : "",
  });
  host.appendChild(msg);

  // Reads prove the provenance — say when this read was generated.
  const asOf = asOfLabel(data.generated_at);
  if (asOf) {
    const asOfEl = el("p", { cls: "pp-why pp-as-of", text: asOf });
    asOfEl.dataset.asOf = String(data.generated_at || "");
    asOfEl.title = tr("Re-reads when a bid switches, a file lands, or a decision is stamped — never a walker.");
    host.appendChild(asOfEl);
  }
  // Fleet as-of (C4): where the bids sit on the loop — counts, never a percent.
  const turns = turnsSummaryLine(fleet);
  if (turns) {
    const turnsEl = el("p", { cls: "pp-why pp-turns", text: turns });
    turnsEl.dataset.fleetTurns = "1";
    turnsEl.title = tr("Pulled · processed · returned per bid, from the loop's own ledgers. Library revisions: press Check library.");
    host.appendChild(turnsEl);
    // B4: the human-triggered server-lane check — re-reads the fleet when done.
    mountCheckLibrary(turnsEl, { fleet, document: host.ownerDocument || document, onDone: onRefetch });
  }

  const stats = el("div", { cls: "pp-stats" });
  stats.appendChild(stat(tr("Projects"), num(totals.projects)));
  stats.appendChild(stat(tr("Bids"), num(totals.bids)));
  stats.appendChild(stat(tr("Sequence rows"), num(totals.sequence_rows)));
  stats.appendChild(stat(tr("Factories aligned"), num(totals.aligned_factory_rows)));
  stats.appendChild(stat(tr("Part types"), num(totals.part_types)));
  host.appendChild(stats);

  const fleetSec = el("section", { cls: "pp-section" });
  fleetSec.appendChild(el("h2", { text: tr("Fleet") }));
  fleetSec.appendChild(
    el("p", { cls: "pp-why", text: tr("Your projects — not a company portfolio. Not a Gantt.") }),
  );
  if (!fleet.length) {
    fleetSec.appendChild(
      el("p", { cls: "pp-why", text: tr("No projects on your account yet — open a bid on www after Request reprocess / Open.") }),
    );
  } else {
    fleetSec.appendChild(
      table(
        [
          tr("Project"),
          tr("Bid"),
          tr("Fed by"),
          tr("Turn"),
          tr("First blocker"),
          tr("Sequence"),
          tr("Batches"),
          tr("Factories"),
          tr("Parts"),
        ],
        fleet.map((row) => {
          const fed = el("span", { cls: "pp-fed-by", text: fedByLabel(row.referenced) });
          fed.title = fedByBasis(row.referenced);
          fed.dataset.door = String(row.referenced?.door || "unknown");
          const turn = el("span", { cls: "pp-turn", text: turnLabel(row.turn) || "—" });
          turn.title = turnBasis(row.turn);
          turn.dataset.turn = String(row.turn?.verdict || "");
          return [
            row.project || "—",
            row.bid_id || "—",
            fed,
            turn,
            blockerLabel(row),
            num(row.sequence_rows),
            num(row.batches),
            num(row.aligned_factories),
            row.part_types == null ? tr("not published") : num(row.part_types),
          ];
        }),
      ),
    );
  }
  host.appendChild(fleetSec);

  const matSec = el("section", { cls: "pp-section" });
  matSec.appendChild(el("h2", { text: tr("Materials by type") }));
  matSec.appendChild(
    el("p", {
      cls: "pp-why",
      text: tr("Part type / IFC / section from published part_index. Trade only when the BOQ already tagged it."),
    }),
  );
  if (!materials.length) {
    matSec.appendChild(el("p", { cls: "pp-why", text: tr("No material index published yet.") }));
  } else {
    matSec.appendChild(
      table(
        [tr("Part type"), tr("Family / IFC"), tr("Instances"), tr("Bids seen")],
        materials.map((row) => [
          row.part_type_id || "—",
          row.section || row.ifc_type || "—",
          num(row.instances),
          num(row.bids),
        ]),
      ),
    );
  }
  host.appendChild(matSec);

  const facSec = el("section", { cls: "pp-section" });
  facSec.appendChild(el("h2", { text: tr("Factory load") }));
  facSec.appendChild(
    el("p", { cls: "pp-why", text: tr("Confirmed alignments only. Load is a count — not capacity %.") }),
  );
  if (!load.length) {
    facSec.appendChild(el("p", { cls: "pp-why", text: tr("No confirmed factory alignments.") }));
  } else {
    facSec.appendChild(
      table(
        [tr("Factory"), tr("Aligned bids"), tr("Items"), tr("Lead (declared)")],
        load.map((row) => [
          row.factory_id || "—",
          num(row.aligned_bids),
          num(row.items),
          row.lead_time_days == null ? tr("not declared") : `${row.lead_time_days}d`,
        ]),
      ),
    );
  }
  host.appendChild(facSec);

  const conSec = el("section", { cls: "pp-section" });
  conSec.appendChild(el("h2", { text: tr("Contention") }));
  if (!contention.length) {
    conSec.appendChild(
      el("p", { cls: "pp-why", text: tr("Quiet — no contention on confirmed factory alignments.") }),
    );
  } else {
    for (const row of contention) {
      const projects = Array.isArray(row.projects) ? row.projects.join(", ") : "";
      conSec.appendChild(
        el("span", {
          cls: "luxon-pill",
          text: `${row.factory_id || "—"} · ${tr("Same factory on more than one project")} · ${projects}`,
        }),
      );
    }
  }
  host.appendChild(conSec);

  const abs = el("div", { cls: "pp-absent" });
  abs.appendChild(el("p", { cls: "pp-kicker", text: tr("Not available") }));
  const ul = el("ul");
  ul.appendChild(el("li", { text: tr("Labor by week is not available") }));
  ul.appendChild(el("li", { text: tr("Factory capacity is not declared — load is a count, not utilization") }));
  ul.appendChild(el("li", { text: tr("Sequence is an index, not a calendar week") }));
  if (absent.labor_by_week) {
    /* copy is sealed above — payload absent is the same honesty */
  }
  abs.appendChild(ul);
  host.appendChild(abs);
  return host;
}

export function mountPlanningProjector({
  document: doc = document,
  onSignIn,
  account = null,
  fetchFleet = fetchPlanningFleet,
} = {}) {
  if (!doc?.body) return null;
  const existing = doc.getElementById(PLANNING_PROJECTOR_ID);
  const root = existing || doc.createElement("div");
  root.id = PLANNING_PROJECTOR_ID;
  root.setAttribute("aria-label", tr("Planning data service"));
  ensurePlanningProjectorStyles(doc);
  doc.body.classList.add("luxon-planning-face");
  if (!existing) doc.body.appendChild(root);
  renderPlanningProjector(root, { note: tr("Loading fleet…") }, { onSignIn, account });
  const load = () =>
    Promise.resolve()
      .then(() => fetchFleet())
      .then((body) => {
        renderPlanningProjector(root, body, { onSignIn, account, onRefetch: load });
      })
      .catch((err) => {
        const status = Number(err?.status);
        const note =
          status === 401 || status === 403
            ? tr("Sign in to load the fleet")
            : status === 0
              ? tr("Gateway not configured")
              : tr("Could not load the planning service");
        renderPlanningProjector(root, { note, fleet: [], totals: {} }, { onSignIn, account });
      });
  void load();
  // As-of: re-read on the human pulse while this face is on screen.
  if (!existing) {
    attachFleetPulses({ refetch: load, isVisible: () => root.isConnected !== false });
  }
  return root;
}
