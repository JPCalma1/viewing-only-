/** Installation note against an issued method. Opening this control does not record. */
import { tr } from "./i18n.js";
import { resolveGatewayAuth } from "./gateway_settings.js";
import { fetchWithDeadline } from "./fetch_deadline.js";

function text(parent, tag, value) {
  const node = document.createElement(tag);
  node.textContent = value;
  parent.append(node);
  return node;
}

async function outcomeFetch(path, init = {}) {
  const { gatewayUrl, authorization } = await resolveGatewayAuth();
  if (!gatewayUrl || !authorization) throw new Error(tr("Sign in to record an installation note."));
  const response = await fetchWithDeadline(`${gatewayUrl.replace(/\/$/, "")}${path}`, {
    ...init,
    headers: { Authorization: authorization, ...(init.headers || {}) },
  }, 20000);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = typeof data.detail === "string" ? data.detail : tr("Could not record the installation note.");
    throw new Error(detail);
  }
  return data;
}

async function outcomeWrite(path, body, key) {
  return outcomeFetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Idempotency-Key": key },
    body: JSON.stringify(body),
  });
}

export function mountOutcomeNote(parent, options = {}) {
  const pin = options.pin || {};
  const section = document.createElement("section");
  section.dataset.outcomeNote = "1";
  text(section, "p", tr("Record an installation note against the issued method. Opening this screen does not record it."));
  const note = document.createElement("textarea");
  note.dataset.outcomeNoteText = "1";
  note.rows = 2;
  note.maxLength = 2000;
  note.setAttribute("aria-label", tr("Installation note"));
  const button = document.createElement("button");
  button.type = "button";
  button.dataset.outcomeRecord = "1";
  button.textContent = tr("Record installation note");
  const output = document.createElement("div");
  section.append(note, button, output);
  parent.append(section);
  const read = options.read || ((path) => outcomeFetch(path, { method: "GET" }));
  const write = options.write || outcomeWrite;
  let pending = false;
  let revision = 0;
  button.addEventListener("click", async () => {
    if (pending) return;
    const value = note.value.trim();
    output.replaceChildren();
    if (!value) {
      text(output, "p", tr("The installation note is empty. Nothing was recorded."));
      return;
    }
    pending = true;
    button.disabled = true;
    try {
      const project = options.project;
      const bid = options.bid;
      const prefix = pin.prefix || options.context?.key_prefix || "";
      const entryId = pin.entry_id || "";
      if (!project || !bid || !prefix || !entryId) throw new Error(tr("No issued method is recorded for this component."));
      const packs = await read(`/v1/deliverables?prefix=${encodeURIComponent(prefix)}`);
      const contents = (packs.deliverables || []).flatMap((row) => row.contents || []);
      const issued = contents.find((row) => String(row.spaces_key || "").endsWith(`${entryId}.method.json`) && row.sha256);
      if (!issued) throw new Error(tr("No issued method is recorded for this component."));
      const saved = await write(
        `/v1/evidence/projects/${encodeURIComponent(project)}/bids/${encodeURIComponent(bid)}/outcomes`,
        {
          decision_id: entryId,
          issued_key: issued.spaces_key,
          issued_sha256: issued.sha256,
          stage: "installation",
          observed_at: new Date().toISOString(),
          expected_revision: revision,
          note: value,
        },
        crypto.randomUUID(),
      );
      revision = Number(saved.revision) || revision;
      const verdict = saved.event?.evaluation?.verdict || "unknown";
      text(output, "p", `${tr("Recorded outcome verdict")} ${verdict}`);
      text(output, "p", saved.event?.evaluation?.field_observation
        ? tr("This outcome is stored as a field observation.")
        : tr("This outcome is not a field measurement."));
      text(output, "p", tr("This outcome does not qualify the method."));
      text(output, "p", tr("Actual completion stays unknown."));
      try {
        const bus = typeof window !== "undefined" ? window.eventBus : null;
        bus?.publish?.("decision:row_added", {
          source: "recorded_outcome_face",
          kind: "recorded_outcome",
          key_prefix: prefix,
          entry_id: entryId,
        });
      } catch {
        /* the note is already stored; the strip's re-read is best-effort */
      }
    } catch (error) {
      text(output, "p", String(error.message || error));
    } finally {
      pending = false;
      button.disabled = false;
    }
  });
  return { button, note };
}
