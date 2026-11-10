/**
 * Tech Console face — the founder's private admin surface.
 *
 * Doctrine: TECH_CONSOLE.md. Read the ops-flag glance, read the ACL, and
 * perform ONE governed write: add/adjust principals on the Spaces ACL doc
 * (sha-guarded; the gateway refuses a doc with zero global admins). The
 * server is the authority — non-admins get an honest 403 face here, never
 * a client-side unlock. Not a twin dashboard: no problems, no missions —
 * only identity, flags, and the audit note.
 */

import { tr } from "./i18n.js";
import { portalHref } from "./tech_console_host.js";
import { approverHonestyView } from "./approver_honesty.js";
import { fetchCalibrationScan } from "./calibration_scan_fetch.js";
import {
  prefixFromSearch,
  renderCalibrationCard,
} from "./calibration_face.js";
import { fetchGeometryLedger } from "./geometry_ledger_fetch.js";
import { renderGeometryLedgerCard } from "./geometry_ledger_face.js";
import {
  fetchConsoleAcl,
  fetchConsoleHealth,
  putConsoleAcl,
} from "./tech_console_client.js";

export const TECH_CONSOLE_ID = "luxon-tech-console";
const STYLE_ID = "luxon-tech-console-styles";

const _tc = `#${TECH_CONSOLE_ID}`;
const CSS = `body.luxon-tech-face{background:#0f1218;color:#d8dbe0}${_tc}{max-width:880px;margin:0 auto;padding:32px 20px}${_tc} .tc-kicker{color:#9bd3ff;font-size:var(--lux-fs-sm, 0.875rem)}${_tc} h1{font-size:var(--lux-fs-xxl,26px);margin:4px 0 8px}${_tc} .tc-lead{color:#9aa1ad;margin:0 0 20px}${_tc} .tc-card{background:#161b22;border:1px solid #2a3140;padding:16px;margin:0 0 16px}${_tc} .tc-card h2{font-size:var(--lux-fs-lg, 1.125rem);margin:0 0 10px}${_tc} .tc-row{display:flex;gap:12px;padding:4px 0;border-bottom:1px solid #1f2530}${_tc} .tc-ok{color:#b7f0d2}${_tc} .tc-warn{color:#ffe08a}${_tc} .tc-bad{color:#ffb4b4}${_tc} table{width:100%;border-collapse:collapse}${_tc} th,${_tc} td{text-align:left;padding:6px 8px;border-bottom:1px solid #1f2530}${_tc} input,${_tc} select{background:#0f1218;color:#d8dbe0;border:1px solid #2a3140;padding:6px 8px}${_tc} button{background:#2a3544;color:#9bd3ff;border:1px solid #3d5a78;padding:6px 14px;font-weight:600}${_tc} .tc-status,.tc-note{color:#9aa1ad;font-size:var(--lux-fs-sm, 0.875rem)}${_tc} .tc-status{margin-top:8px}${_tc} a{color:#9bd3ff}`;

function el(tag, opts = {}, kids = []) {
  const node = document.createElement(tag);
  if (opts.text != null) node.textContent = opts.text;
  if (opts.cls) node.className = opts.cls;
  if (opts.href) node.href = opts.href;
  if (opts.type) node.type = opts.type;
  if (opts.value != null) node.value = opts.value;
  if (opts.placeholder) node.placeholder = opts.placeholder;
  for (const k of ["role", "aria-live", "aria-label"]) {
    if (opts[k] != null) node.setAttribute(k, opts[k]);
  }
  for (const c of kids) {
    if (c) node.appendChild(c);
  }
  return node;
}

function ensureStyles(doc = document) {
  if (!doc.head || doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = CSS;
  doc.head.appendChild(style);
}

function flagRow(label, ok, okText, warnText) {
  return el("div", { cls: "tc-row" }, [
    el("span", { text: label }),
    el("strong", { cls: ok ? "tc-ok" : "tc-warn", text: ok ? okText : warnText }),
  ]);
}

/** Health card — booleans and role names only; the gateway never sends secrets. */
export function renderHealthCard(health) {
  const acl = health?.acl || {};
  const guest = health?.guest_defaults || {};
  const entra = health?.entra || {};
  const ret = health?.sharepoint_return || {};
  const card = el("section", { cls: "tc-card" }, [el("h2", { text: tr("Ops flags — the glance") })]);
  card.appendChild(
    flagRow(tr("ACL configured"), Boolean(acl.configured), `${tr("yes")} (${acl.source || ""})`, tr("no — everyone is admin (or none when fail-closed)")),
  );
  card.appendChild(flagRow(tr("Fail-closed"), Boolean(acl.fail_closed), tr("on"), tr("off")));
  card.appendChild(
    flagRow(
      tr("Guest defaults safe"),
      !guest.invite_hazard,
      tr("safe"),
      tr("Warning — guests not on the list get {role}").replace("{role}", String(guest.default_auth_role || "") + (guest.default_auth_classes_set ? " + classes" : "")),
    ),
  );
  // Approver honesty (G3): default-class grant first; 403 only when no grant.
  const honesty = approverHonestyView(health);
  if (honesty.grantOn || honesty.grantGlobal) {
    card.appendChild(flagRow(tr("Who can Approve"), false, "", honesty.text));
  } else if (Number.isFinite(Number(acl.approvers_total))) {
    card.appendChild(
      flagRow(
        tr("Who can Approve"),
        !acl.approver_hazard,
        tr("{n} approvers").replace("{n}", String(acl.approvers_total)),
        tr("Warning — only {n} can approve. Everyone else signs in as {role} and is blocked at Approve. Add approvers below.")
          .replace("{n}", String(acl.approvers_total))
          .replace("{role}", String(guest.default_auth_role || "viewer")),
      ),
    );
  }
  card.appendChild(flagRow(tr("Entra JWTs"), Boolean(entra.configured), tr("configured"), tr("not configured")));
  card.appendChild(
    el("div", { cls: "tc-row" }, [
      el("span", { text: tr("Domain allowlist") }),
      el("strong", { text: String(entra.required_domain_csv || "—") }),
    ]),
  );
  card.appendChild(flagRow(tr("Shared bearer"), Boolean(entra.shared_bearer_disabled), tr("disabled (Entra-only)"), tr("still accepted")));
  card.appendChild(flagRow(tr("SharePoint Return write"), Boolean(ret.enabled), tr("on"), tr("off")));
  card.appendChild(flagRow(tr("Audit HMAC chain"), Boolean(health?.audit_chain), tr("on"), tr("off")));
  return card;
}

/** ACL card — principals table + the add-admin form (Spaces source only). */
export function renderAclCard(aclBody, { onWrite } = {}) {
  const card = el("section", { cls: "tc-card" }, [el("h2", { text: tr("Who holds the keys") })]);
  const doc = aclBody?.doc && typeof aclBody.doc === "object" ? aclBody.doc : {};
  const admins = Number(aclBody?.global_admins || 0);
  card.appendChild(
    el("p", {
      cls: admins >= 2 ? "tc-note tc-ok" : "tc-note tc-bad",
      text:
        admins >= 2
          ? tr("{n} global admins — continuity holds.").replace("{n}", String(admins))
          : tr("Only {n} global admin — one lost token locks the platform. Add a second.").replace("{n}", String(admins)),
    }),
  );

  const rows = Object.entries(doc).map(([subject, row]) => [
    subject,
    (row?.roles_global || []).join(", ") || "—",
    Object.entries(row?.projects || {})
      .map(([slug, roles]) => `${slug}: ${(roles || []).join("/")}`)
      .join(" · ") || "—",
  ]);
  const table = el("table");
  const head = el("tr");
  for (const h of [tr("Subject"), tr("Global roles"), tr("Project roles")]) head.appendChild(el("th", { text: h }));
  table.appendChild(head);
  for (const cells of rows) {
    const trEl = el("tr");
    for (const c of cells) trEl.appendChild(el("td", { text: c }));
    table.appendChild(trEl);
  }
  if (!rows.length) table.appendChild(el("tr", {}, [el("td", { text: tr("No principals listed.") })]));
  card.appendChild(table);

  if (aclBody?.writable) {
    const email = el("input", { placeholder: tr("second-admin@mdcc.com.ph"), "aria-label": tr("Admin email") });
    const btn = el("button", { type: "button", text: tr("Add global admin") });
    const status = el("div", { cls: "tc-status", role: "status", "aria-live": "polite" });
    btn.addEventListener("click", () => {
      const v = String(email.value || "").trim().toLowerCase();
      if (!v || !v.includes("@")) {
        status.textContent = tr("Enter a work email.");
        return;
      }
      const next = { ...doc, [v]: { ...(doc[v] || {}), roles_global: ["admin"] } };
      status.textContent = tr("Writing…");
      onWrite?.(next, aclBody?.doc_sha256 || "", status);
    });
    const form = el("div", { cls: "tc-row" }, [email, btn]);
    card.appendChild(form);
    card.appendChild(status);
  } else {
    card.appendChild(
      el("p", {
        cls: "tc-note",
        text:
          aclBody?.source === "env_json"
            ? tr("ACL lives in OPENCLAW_PROJECT_ACL_JSON (DigitalOcean console) — move it to OPENCLAW_PROJECT_ACL_SPACES_KEY to edit here.")
            : tr("No writable ACL source — set OPENCLAW_PROJECT_ACL_SPACES_KEY."),
      }),
    );
  }
  return card;
}

export function renderTechConsole(host, state, handlers = {}) {
  if (!host) return host;
  host.replaceChildren();
  host.appendChild(el("p", { cls: "tc-kicker", text: tr("Tech Console") }));
  host.appendChild(el("h1", { text: tr("Keys, flags, and continuity") }));
  host.appendChild(
    el("p", {
      cls: "tc-lead",
      text: tr("Admin-only. Identity and ops flags — never problems, never a twin board. Writes are sha-guarded and audited; a doc with zero admins is refused."),
    }),
  );
  if (state.note) {
    host.appendChild(el("p", { cls: "tc-note", role: "status", text: state.note }));
  }
  if (state.health) host.appendChild(renderHealthCard(state.health));
  if (state.acl) host.appendChild(renderAclCard(state.acl, handlers));
  host.appendChild(
    renderCalibrationCard(state.calibration, {
      prefix: state.calPrefix,
      onSignIn: handlers.onSignIn,
    }),
  );
  host.appendChild(
    renderGeometryLedgerCard(state.geometry, {
      prefix: state.calPrefix,
      onSignIn: handlers.onSignIn,
    }),
  );
  host.appendChild(
    el("p", { cls: "tc-note" }, [
      el("a", { href: portalHref(), text: tr("← Back to the portal") }),
    ]),
  );
  return host;
}

export function mountTechConsole({ document: doc = document, onSignIn } = {}) {
  if (!doc?.body) return null;
  ensureStyles(doc);
  const existing = doc.getElementById(TECH_CONSOLE_ID);
  const root = existing || doc.createElement("div");
  root.id = TECH_CONSOLE_ID;
  root.setAttribute("aria-label", tr("Tech Console"));
  doc.body.classList.add("luxon-tech-face");
  if (!existing) doc.body.appendChild(root);

  const state = {
    note: tr("Loading the console…"),
    health: null,
    acl: null,
    calibration: { kind: "calibration.v1" },
    geometry: { kind: "geometry_ledger.v1", present: false },
    calPrefix: prefixFromSearch(),
  };
  renderTechConsole(root, state, { onSignIn });

  const paint = () => renderTechConsole(root, state, { onWrite: write, onSignIn });

  async function load() {
    try {
      const [health, acl] = await Promise.all([fetchConsoleHealth(), fetchConsoleAcl()]);
      state.health = health;
      state.acl = acl;
      state.calPrefix = prefixFromSearch();
      try {
        state.calibration = await fetchCalibrationScan();
      } catch (calErr) {
        const st = Number(calErr?.status);
        state.calibration = {
          kind: "calibration.v1",
          unread: true,
          status: Number.isFinite(st) ? st : 0,
          detail: String(calErr?.message || "unread"),
        };
      }
      try {
        state.geometry = await fetchGeometryLedger(state.calPrefix);
      } catch {
        state.geometry = { kind: "geometry_ledger.v1", present: false };
      }
      state.note = "";
    } catch (err) {
      const status = Number(err?.status);
      state.note =
        status === 401 || status === 403
          ? tr("Admin role required — sign in with the admin account.")
          : status === 0
            ? tr("Gateway not configured")
            : String(err?.message || tr("Could not load the console."));
    }
    paint();
  }

  function write(nextDoc, expectedSha, statusEl) {
    void putConsoleAcl(nextDoc, expectedSha)
      .then((body) => {
        state.acl = body;
        statusEl.textContent = tr("Written — other gateway workers refresh within 60s.");
        paint();
      })
      .catch((err) => {
        statusEl.textContent = String(err?.message || err);
      });
  }

  void load();
  return root;
}
