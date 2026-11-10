/**
 * Pre-governance package confirm — file list + version label (no PDF viewer).
 * Sticky project · bid · Snapshot identity so Luxon file paths do not look
 * like the wrong project (UAT: large-project vs active bid).
 */

import { pathwayButton } from "./pathway_button.js";
import { resolveGatewayAuth } from "./gateway_settings.js";
import { fetchWithDeadline } from "./fetch_deadline.js";
import { filesListPath } from "./files_query.js";
import { tr } from "./i18n.js";

/**
 * @param {object} opts
 * @param {HTMLElement} opts.parent
 * @param {string} opts.project
 * @param {string} opts.bid
 * @param {string} [opts.versionLabel]
 * @param {string} [opts.snapshotRunId]
 * @param {string} [opts.keyPrefix]
 * @returns {Promise<{ refresh: () => Promise<void> }>}
 */
const STYLE_ID = "luxon-bid-package-confirm-styles";

function ensureStyles() {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    .bid-package-confirm {
      margin-top: 12px;
      padding: 10px 12px;
      border: 1px solid #3a3d45;
      border-radius: 8px;
      background: #1b1e25;
      font-size: var(--lux-fs-xs, 0.8rem);
      color: #d8dce3;
    }
    .bid-package-confirm-identity {
      margin: 0 0 8px;
      padding: 8px 10px;
      border-radius: 6px;
      border: 1px solid #3d8bfd;
      background: #222833;
      color: #e8eef8;
      font-size: var(--lux-fs-xs, 0.8rem);
      font-weight: 700;
      line-height: 1.35;
    }
    .bid-package-confirm-identity span {
      display: block;
      font-weight: 600;
      font-size: var(--lux-fs-xs, 0.8rem);
      color: #9eb4d4;
      margin-top: 2px;
    }
    .bid-package-confirm-head { margin-bottom: 6px; }
    .bid-package-confirm-meta { color: #9a9da6; font-size: var(--lux-fs-xs, 0.8rem); margin-top: 2px; }
    .bid-package-confirm-list {
      margin: 6px 0 0;
      padding-left: 1.2em;
      max-height: 140px;
      overflow: auto;
    }
    .bid-package-confirm-paths {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 8px;
    }
    .bid-package-confirm-count { color: #9a9da6; font-size: var(--lux-fs-xs, 0.8rem); }
  `;
  document.head.appendChild(style);
}

/**
 * @param {object} opts
 * @returns {string}
 */
export function formatPackageCheckIdentity(opts = {}) {
  const project = String(opts.project || "").trim() || "—";
  const bid = String(opts.bid || "").trim() || "—";
  const runId =
    String(opts.snapshotRunId || "").trim() ||
    String(opts.versionLabel || "")
      .split("·")[0]
      .trim();
  const snap = runId || "—";
  return `Project ${project} · Bid ${bid} · Snapshot ${snap}`;
}

export async function mountBidPackageConfirm(opts) {
  const parent = opts.parent;
  ensureStyles();
  parent.replaceChildren();
  parent.classList.add("bid-package-confirm");

  const identity = document.createElement("div");
  identity.className = "bid-package-confirm-identity";
  identity.dataset.packageCheckIdentity = "1";
  identity.textContent = formatPackageCheckIdentity(opts);
  const hint = document.createElement("span");
  hint.textContent = tr(
    "Reviewing this open bid — AEP AI paths below are storage keys for this package, not another project name.",
  );
  identity.appendChild(hint);
  parent.appendChild(identity);

  const head = document.createElement("div");
  head.className = "bid-package-confirm-head";
  const title = document.createElement("strong");
  title.textContent = tr("Package check");
  head.appendChild(title);
  const meta = document.createElement("div");
  meta.className = "bid-package-confirm-meta";
  meta.textContent = `${opts.project}/${opts.bid}${
    opts.versionLabel ? ` · ${opts.versionLabel}` : ""
  }`;
  head.appendChild(meta);
  const honesty = document.createElement("div");
  honesty.className = "bid-package-confirm-meta";
  const activeSnapshot = /(?:^|·\s*)Active\s*$/i.test(String(opts.versionLabel || ""));
  honesty.textContent = activeSnapshot
    ? tr("File list only — this Active snapshot is already open.")
    : tr(
        "File list only — not the 3D preview. Open the Active snapshot in Versions to see STEP on the main canvas.",
      );
  head.appendChild(honesty);
  parent.appendChild(head);

  const body = document.createElement("div");
  body.className = "bid-package-confirm-body";
  body.textContent = tr("Loading upload receipt…");
  parent.appendChild(body);

  const paths = document.createElement("div");
  paths.className = "bid-package-confirm-paths";
  paths.appendChild(pathwayButton(tr("Open Files →"), { id: "files" }));
  // Phase 5: mounted inside #versions_panel, "Open Versions →" is a self-loop
  // (the publish re-opens the panel we're already in). Act on this bid's row
  // instead: the loaded row when one is (disabled = already on the canvas),
  // else the newest row's own Open — never "Open in new tab", never older.
  const versionsHost = parent.closest?.("#versions_panel");
  paths.appendChild(pathwayButton(tr("Open Versions →"), { id: "versions" }, versionsHost ? {
    onClick: () => {
      try {
        const rowOpen =
          versionsHost.querySelector('[data-versions-table] button[data-versions-primary-open][data-versions-current-open="1"]') ||
          versionsHost.querySelector("[data-versions-table] button[data-versions-primary-open]");
        if (rowOpen && !rowOpen.disabled) rowOpen.click();
        (rowOpen?.closest("tr") || versionsHost.querySelector("[data-versions-table]"))?.scrollIntoView?.({ block: "nearest" });
      } catch {
        /* row open is best-effort; the table stays visible either way */
      }
    },
  } : {}));
  paths.appendChild(pathwayButton(tr("Open Platform Command →"), { id: "manufacturing" }));
  parent.appendChild(paths);

  async function refresh() {
    body.replaceChildren();
    const auth = await resolveGatewayAuth();
    if (!auth.configured) {
      body.textContent = tr("Not connected — open Chat → Settings.");
      body.appendChild(document.createElement("br"));
      body.appendChild(pathwayButton(tr("Open Chat settings →"), { id: "chat" }));
      return;
    }
    try {
      const url =
        auth.gatewayUrl.replace(/\/+$/, "") +
        filesListPath(opts.project, opts.bid, opts.keyPrefix);
      const r = await fetchWithDeadline(url, {
        mode: "cors",
        cache: "no-store",
        headers: { Authorization: auth.authorization },
      });
      if (r.status === 404) {
        body.textContent = tr("No upload receipt yet — Add Files, then return here.");
        body.appendChild(document.createElement("br"));
        body.appendChild(pathwayButton(tr("Add files →"), { id: "bid_upload" }));
        return;
      }
      if (!r.ok) {
        body.textContent = `${tr("Could not load files")}: HTTP ${r.status}`;
        body.appendChild(document.createElement("br"));
        if (r.status === 401 || r.status === 403) {
          body.appendChild(pathwayButton(tr("Open Help →"), { id: "help" }));
        }
        body.appendChild(pathwayButton(tr("Open Chat settings →"), { id: "chat" }));
        return;
      }
      const data = await r.json();
      const files = Array.isArray(data?.files) ? data.files : [];
      if (!files.length) {
        body.textContent = tr("No upload receipt yet — Add Files, then return here.");
        body.appendChild(document.createElement("br"));
        body.appendChild(pathwayButton(tr("Add files →"), { id: "bid_upload" }));
        return;
      }
      const ul = document.createElement("ul");
      ul.className = "bid-package-confirm-list";
      for (const f of files.slice(0, 20)) {
        const li = document.createElement("li");
        const name = String(f.relPath || f.path || "").trim() || "—";
        const st = String(f.status || "").trim();
        li.textContent = st ? `${name} (${st})` : name;
        ul.appendChild(li);
      }
      if (files.length > 20) {
        const more = document.createElement("li");
        more.textContent = tr("…and {n} more").replace(
          "{n}",
          String(files.length - 20),
        );
        ul.appendChild(more);
      }
      const count = document.createElement("div");
      count.className = "bid-package-confirm-count";
      count.textContent = tr("{n} file(s) on this bid").replace(
        "{n}",
        String(files.length),
      );
      body.appendChild(count);
      body.appendChild(ul);
    } catch (e) {
      body.textContent = `${tr("Could not load files")}: ${e?.message || e}`;
      body.appendChild(document.createElement("br"));
      body.appendChild(pathwayButton(tr("Open Chat settings →"), { id: "chat" }));
    }
  }

  await refresh();
  return { refresh };
}
