/**
 * Quiet worked / stuck pair on the one-forward-move strip (K1).
 * A click sends the person-seal stage, the verdict, an optional note, and the
 * layout on screen. Nothing is sent on paint. The note starts empty.
 * The route refuses a lab session and a shared bearer; this module does not.
 */
import { fetchWithDeadline } from "./fetch_deadline.js";
import { screenLayout } from "./friction_evidence.js";
import { resolveGatewayAuth } from "./gateway_settings.js";
import { tr } from "./i18n.js";

/** Person-seal stage for a forward move. A step the seal does not name stays off. */
const STAGE_FOR_STEP = Object.freeze({
  sign_in: "sign_in",
  bind: "bind",
  pull: "pull",
  process: "process",
  open: "check",
  decide: "check",
  return: "return",
});

export function stageForForwardStep(step) {
  return STAGE_FOR_STEP[String(step || "").trim().toLowerCase()] || "";
}

async function postJourneyEvidence(prefix, body) {
  const auth = await resolveGatewayAuth();
  if (!auth?.configured || !auth.authorization) {
    return { ok: false, unconfigured: true };
  }
  const key =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const url = `${String(auth.gatewayUrl || "").replace(/\/+$/, "")}/v1/bids/${prefix}/journey-evidence`;
  const response = await fetchWithDeadline(url, {
    method: "POST",
    mode: "cors",
    cache: "no-store",
    headers: {
      Authorization: auth.authorization,
      "Content-Type": "application/json",
      "Idempotency-Key": key,
    },
    body: JSON.stringify(body),
  });
  let detail = "";
  try {
    const payload = await response.json();
    if (typeof payload?.detail === "string") detail = payload.detail;
  } catch {
    detail = "";
  }
  if (!response.ok) return { ok: false, detail: detail || "Journey evidence was not recorded." };
  return { ok: true, detail: "" };
}

/**
 * Paint the pair into the forward-move strip. Returns null when this step
 * has no person-seal stage or the open bid has no prefix.
 * @param {HTMLElement} parent
 * @param {{ document?: Document, prefix?: string, stage?: string, postEvidence?: Function, readLayout?: Function }} [opts]
 */
export function paintJourneyEvidence(parent, opts = {}) {
  const stage = String(opts.stage || "");
  const prefix = String(opts.prefix || "").trim();
  if (!parent || !stage || !prefix) return null;
  const doc = opts.document || parent.ownerDocument || document;
  const post = typeof opts.postEvidence === "function" ? opts.postEvidence : postJourneyEvidence;
  const readLayout = typeof opts.readLayout === "function" ? opts.readLayout : screenLayout;

  const host = doc.createElement("span");
  host.setAttribute("data-journey-evidence", "1");
  host.setAttribute("data-journey-evidence-stage", stage);

  const note = doc.createElement("input");
  note.type = "text";
  note.value = "";
  note.maxLength = 500;
  note.setAttribute("data-journey-evidence-note", "1");
  note.setAttribute("aria-label", tr("Optional note"));
  note.placeholder = tr("Optional note");
  host.appendChild(note);

  const status = doc.createElement("span");
  status.setAttribute("data-journey-evidence-status", "1");
  status.textContent = "";

  let pending = false;
  const send = (verdict) => {
    if (pending) return;
    pending = true;
    const layout = String(readLayout() || "");
    const body = {
      stage,
      verdict,
      note: String(note.value || "").trim().slice(0, 500),
    };
    if (layout === "spine" || layout === "panes" || layout === "classic") body.layout = layout;
    Promise.resolve()
      .then(() => post(prefix, body))
      .then((result) => {
        if (!status.isConnected) return;
        if (result?.ok) status.textContent = tr("Recorded.");
        else if (result?.unconfigured) status.textContent = tr("Gateway not configured");
        else status.textContent = result?.detail || tr("Journey evidence was not recorded.");
      })
      .catch(() => {
        if (!status.isConnected) return;
        status.textContent = tr("Journey evidence was not recorded.");
      })
      .finally(() => {
        pending = false;
      });
  };

  const worked = doc.createElement("button");
  worked.type = "button";
  worked.className = "luxon-pathway-btn luxon-pathway-btn--quiet";
  worked.setAttribute("data-journey-evidence-verdict", "worked");
  worked.textContent = tr("This worked");
  worked.addEventListener("click", () => send("worked"));
  host.appendChild(worked);

  const stuck = doc.createElement("button");
  stuck.type = "button";
  stuck.className = "luxon-pathway-btn luxon-pathway-btn--quiet";
  stuck.setAttribute("data-journey-evidence-verdict", "stuck");
  stuck.textContent = tr("I'm stuck here");
  stuck.addEventListener("click", () => send("stuck"));
  host.appendChild(stuck);
  host.appendChild(status);
  parent.appendChild(host);
  return host;
}
