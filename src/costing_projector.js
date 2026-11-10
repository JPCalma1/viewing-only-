/**
 * Read-only Costing projector — consumes GET /v1/costing/fleet only.
 * Never Approves. Never sums a bid total. Every row pathways to www.
 */

import { mountCheckLibrary } from "./feed_revision_face.js";
import { tr } from "./i18n.js";
import { fetchCostingFleet } from "./costing_client.js";
import { portalHref } from "./costing_host.js";
import { ensureCostingProjectorStyles } from "./costing_projector_styles.js";
import { asOfLabel, attachFleetPulses, fedByBasis, fedByLabel, turnBasis, turnLabel, turnsSummaryLine } from "./fleet_read_face.js";

export const COSTING_PROJECTOR_ID = "luxon-costing-projector";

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

export function coverageLabel(row) {
  if (!row || row.hints_published === false) return tr("hints not published");
  if (row.coverage == null) return tr("hints not published");
  const matched = num(row.matched_lines);
  const total = num(row.hint_rows);
  return tr("{matched} of {total}")
    .replace("{matched}", String(matched))
    .replace("{total}", String(total));
}

export function rateLabel(row) {
  if (!row) return "—";
  if (row.rate_varies) {
    const lo = row.rate_min_php;
    const hi = row.rate_max_php;
    if (lo != null && hi != null) return `${tr("rate varies")} · ${lo}–${hi}`;
    return tr("rate varies");
  }
  if (row.suggested_rate_php == null || row.suggested_rate_php === "") return "—";
  return String(row.suggested_rate_php);
}

function stat(label, value) {
  return el("div", { cls: "cp-stat" }, [
    el("span", { text: label }),
    el("strong", { text: String(value) }),
  ]);
}

function table(headers, rows) {
  const t = el("table", { cls: "cp-table" });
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

export function renderCostingProjector(host, payload, { onSignIn, account, onRefetch } = {}) {
  if (!host) return host;
  host.replaceChildren();
  const data = payload && typeof payload === "object" ? payload : {};
  const totals = data.totals && typeof data.totals === "object" ? data.totals : {};
  const fleet = Array.isArray(data.fleet) ? data.fleet : [];
  const materials = Array.isArray(data.materials) ? data.materials : [];
  const unmatched = Array.isArray(data.unmatched) ? data.unmatched : [];
  const spread = Array.isArray(data.rate_spread) ? data.rate_spread : [];

  host.appendChild(el("p", { cls: "cp-kicker", text: tr("Costing data service") }));
  host.appendChild(el("h1", { cls: "cp-title", text: tr("Read-only book of rates") }));
  host.appendChild(
    el("p", {
      cls: "cp-lead",
      text: tr(
        "Historical hints across your projects. Advisory — never the client price. Writes and Approve stay on www.",
      ),
    }),
  );

  const actions = el("div", { cls: "cp-actions" });
  const www = el("a", {
    cls: "cp-btn",
    href: portalHref(),
    text: tr("Open on www.mdcc.online →"),
    target: "_blank",
    rel: "noopener noreferrer",
  });
  actions.appendChild(www);
  if (!account && typeof onSignIn === "function") {
    const btn = el("button", { cls: "cp-btn cp-btn--ghost", type: "button", text: tr("Sign in with Microsoft") });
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
    cls: "cp-why cp-status",
    role: "status",
    "aria-live": "polite",
    text: data.note ? String(data.note) : "",
  });
  host.appendChild(msg);

  // Reads prove the provenance — say when this read was generated.
  const asOf = asOfLabel(data.generated_at);
  if (asOf) {
    const asOfEl = el("p", { cls: "cp-why cp-as-of", text: asOf });
    asOfEl.dataset.asOf = String(data.generated_at || "");
    asOfEl.title = tr("Re-reads when a bid switches, a file lands, or a decision is stamped — never a walker.");
    host.appendChild(asOfEl);
  }
  // Fleet as-of (C4): where the bids sit on the loop — counts, never a percent.
  const turns = turnsSummaryLine(fleet);
  if (turns) {
    const turnsEl = el("p", { cls: "cp-why cp-turns", text: turns });
    turnsEl.dataset.fleetTurns = "1";
    turnsEl.title = tr("Pulled · processed · returned per bid, from the loop's own ledgers. Library revisions: press Check library.");
    host.appendChild(turnsEl);
    // B4: the human-triggered server-lane check — re-reads the fleet when done.
    mountCheckLibrary(turnsEl, { fleet, document: host.ownerDocument || document, onDone: onRefetch });
  }

  const stats = el("div", { cls: "cp-stats" });
  stats.appendChild(stat(tr("Projects"), num(totals.projects)));
  stats.appendChild(stat(tr("Bids"), num(totals.bids)));
  stats.appendChild(stat(tr("BOQ lines"), num(totals.boq_lines)));
  stats.appendChild(stat(tr("Matched hints"), num(totals.matched_lines)));
  stats.appendChild(stat(tr("Unmatched"), num(totals.unmatched_lines)));
  host.appendChild(stats);

  const fleetSec = el("section", { cls: "cp-section" });
  fleetSec.appendChild(el("h2", { text: tr("Fleet") }));
  fleetSec.appendChild(
    el("p", {
      cls: "cp-why",
      text: tr("Your projects — advisory rates from published hints. Never a bid total."),
    }),
  );
  if (!fleet.length) {
    fleetSec.appendChild(
      el("p", {
        cls: "cp-why",
        text: tr("No projects on your account yet — open a bid on www after Request reprocess / Open."),
      }),
    );
  } else {
    fleetSec.appendChild(
      table(
        [tr("Project"), tr("Bid"), tr("Fed by"), tr("Turn"), tr("BOQ lines"), tr("Hints"), tr("Coverage"), tr("Bands")],
        fleet.map((row) => {
          const fed = el("span", { cls: "cp-fed-by", text: fedByLabel(row.referenced) });
          fed.title = fedByBasis(row.referenced);
          fed.dataset.door = String(row.referenced?.door || "unknown");
          const turn = el("span", { cls: "cp-turn", text: turnLabel(row.turn) || "—" });
          turn.title = turnBasis(row.turn);
          turn.dataset.turn = String(row.turn?.verdict || "");
          return [
            row.project || "—",
            row.bid_id || "—",
            fed,
            turn,
            num(row.boq_lines),
            row.hints_published ? num(row.hint_rows) : tr("hints not published"),
            coverageLabel(row),
            row.band_rows == null ? tr("not published") : num(row.band_rows),
          ];
        }),
      ),
    );
  }
  host.appendChild(fleetSec);

  const matSec = el("section", { cls: "cp-section" });
  matSec.appendChild(el("h2", { text: tr("Hints by material") }));
  matSec.appendChild(
    el("p", {
      cls: "cp-why",
      text: tr("Material slug / item code from published costing hints. Suggested rate is advisory."),
    }),
  );
  if (!materials.length) {
    matSec.appendChild(el("p", { cls: "cp-why", text: tr("No costing hints published yet.") }));
  } else {
    matSec.appendChild(
      table(
        [tr("Material"), tr("Suggested rate"), tr("Match method"), tr("Samples"), tr("Bids seen")],
        materials.map((row) => [
          row.material_slug || row.item_code || "—",
          rateLabel(row),
          row.match_method || "—",
          num(row.sample_count),
          num(row.bids),
        ]),
      ),
    );
  }
  host.appendChild(matSec);

  const unSec = el("section", { cls: "cp-section" });
  unSec.appendChild(el("h2", { text: tr("Unmatched lines") }));
  unSec.appendChild(
    el("p", {
      cls: "cp-why",
      text: tr("Lines with no historical match — not a missing price, a missing reference."),
    }),
  );
  if (!unmatched.length) {
    unSec.appendChild(el("p", { cls: "cp-why", text: tr("No unmatched lines in published hints.") }));
  } else {
    unSec.appendChild(
      table(
        [tr("Material"), tr("Description"), tr("Lines"), tr("Bids seen")],
        unmatched.map((row) => [
          row.material_slug || row.item_code || "—",
          row.description || "—",
          num(row.lines),
          num(row.bids),
        ]),
      ),
    );
  }
  host.appendChild(unSec);

  const sprSec = el("section", { cls: "cp-section" });
  sprSec.appendChild(el("h2", { text: tr("Rate spread") }));
  if (!spread.length) {
    sprSec.appendChild(
      el("p", { cls: "cp-why", text: tr("Quiet — no rate spread on published hints.") }),
    );
  } else {
    for (const row of spread) {
      const projects = Array.isArray(row.projects) ? row.projects.join(", ") : "";
      sprSec.appendChild(
        el("span", {
          cls: "luxon-pill",
          text: `${row.material_slug || "—"} · ${tr("Same material, different suggested rates across bids")} · ${row.rate_min_php}–${row.rate_max_php} · ${projects}`,
        }),
      );
    }
  }
  host.appendChild(sprSec);

  const abs = el("div", { cls: "cp-absent" });
  abs.appendChild(el("p", { cls: "cp-kicker", text: tr("Not available") }));
  const ul = el("ul");
  ul.appendChild(el("li", { text: tr("A bid total is not available — suggested rates are not summed") }));
  ul.appendChild(el("li", { text: tr("Client prices stay in commercial workbooks — costing is advisory") }));
  ul.appendChild(el("li", { text: tr("Live market rates are not available") }));
  ul.appendChild(el("li", { text: tr("Odoo is not the source of record for prices") }));
  abs.appendChild(ul);
  host.appendChild(abs);
  return host;
}

export function mountCostingProjector({
  document: doc = document,
  onSignIn,
  account = null,
  fetchFleet = fetchCostingFleet,
} = {}) {
  if (!doc?.body) return null;
  const existing = doc.getElementById(COSTING_PROJECTOR_ID);
  const root = existing || doc.createElement("div");
  root.id = COSTING_PROJECTOR_ID;
  root.setAttribute("aria-label", tr("Costing data service"));
  ensureCostingProjectorStyles(doc);
  doc.body.classList.add("luxon-costing-face");
  if (!existing) doc.body.appendChild(root);
  renderCostingProjector(root, { note: tr("Loading costing book…") }, { onSignIn, account });
  const load = () =>
    Promise.resolve()
      .then(() => fetchFleet())
      .then((body) => {
        renderCostingProjector(root, body, { onSignIn, account, onRefetch: load });
      })
      .catch((err) => {
        const status = Number(err?.status);
        const note =
          status === 401 || status === 403
            ? tr("Sign in to load the costing book")
            : status === 0
              ? tr("Gateway not configured")
              : tr("Could not load the costing service");
        renderCostingProjector(root, { note, fleet: [], totals: {} }, { onSignIn, account });
      });
  void load();
  // As-of: re-read on the human pulse while this face is on screen.
  if (!existing) {
    attachFleetPulses({ refetch: load, isVisible: () => root.isConnected !== false });
  }
  return root;
}
