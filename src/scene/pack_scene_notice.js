/**
 * NS-228. An issued pack opens from its sha. No pack record leaves Open unchanged.
 * The gateway path is relative. This module never fetches a public artifact URL.
 */

import { gatewayFetch } from "../gateway/client.js";
import { tr } from "../i18n.js";
import { pathwayButton } from "../pathway_button.js";

const SHA = /^[0-9a-f]{64}$/;
const SLUG = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,120}$/;
const DEFLECTION = /^[A-Za-z0-9. ]{1,40}$/;

export function issuedScenePath(project, bid, sha, name) {
  const p = String(project || "").trim();
  const b = String(bid || "").trim();
  const s = String(sha || "").trim().toLowerCase();
  const n = String(name || "").trim();
  if (!SLUG.test(p) || !SLUG.test(b) || !SHA.test(s) || !NAME.test(n)) return "";
  const q = new URLSearchParams({ sha: s, name: n });
  return `/v1/projects/${p}/bids/${b}/issued-scene?${q}`;
}

export async function loadIssuedScene(project, bid, sha, name, opts = {}) {
  const path = issuedScenePath(project, bid, sha, name);
  if (!path.startsWith("/v1/") || path.includes("://")) return { status: "refused" };
  const fetchImpl = opts.fetch || gatewayFetch;
  let res;
  try {
    res = await fetchImpl(path, { method: "GET" }, opts);
  } catch {
    return { status: "unread" };
  }
  if (!res || res.status === 404) return { status: "none" };
  if (!res.ok) return { status: "unread" };
  let body = {};
  try {
    body = await res.json();
  } catch {
    return { status: "unread" };
  }
  const got = String(body?.sha256 || "").trim().toLowerCase();
  if (got !== String(sha || "").trim().toLowerCase() || !SHA.test(got)) return { status: "unread" };
  const record = {
    status: "match",
    sha256: got,
    spaces_key: String(body?.spaces_key || ""),
    kind: body?.kind === "stl" ? "stl" : "scene",
  };
  const deflection = String(body?.deflection || "").trim();
  if (record.kind === "stl" && DEFLECTION.test(deflection)) record.deflection = deflection;
  return record;
}

export function paintIssuedPack(host, record, opts = {}) {
  if (!host) return null;
  const doc = opts.document || host.ownerDocument || document;
  const existing = host.querySelector("[data-issued-pack]");
  const sha = String(record?.sha256 || "").trim().toLowerCase();
  if (record?.status !== "match" || !SHA.test(sha)) {
    existing?.remove();
    return null;
  }
  const el = existing || doc.createElement("div");
  el.setAttribute("data-issued-pack", "1");
  el.replaceChildren();
  const words = doc.createElement("span");
  words.textContent = `${tr("Issued pack")} ${sha}`;
  el.appendChild(words);
  if (record.kind === "stl") {
    const line = doc.createElement("span");
    if (record.deflection) line.textContent = `${tr("Deflection")} ${record.deflection}`;
    else line.textContent = tr("deflection is not on this pack");
    el.appendChild(line);
    if (!record.deflection) {
      el.appendChild(pathwayButton("Re-Process", { id: "versions" }, { document: doc }));
    }
  }
  if (!el.parentNode) host.appendChild(el);
  return el;
}
