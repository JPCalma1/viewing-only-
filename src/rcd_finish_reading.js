/**
 * RCD² finish-schedule reading (FABLE_3_0 Phase 3 · D2).
 *
 * Beside the RCD² form — never in it — the sentences Process read from the
 * finish / partition schedules (RCD¹ rows with parameter `finish_schedule`),
 * each with the file and page it came from and one button: *Use for the
 * focused rule →*. The person clicks; the sentence lands in the ceiling /
 * wall / floor rule they last touched (wall when none) and stays editable.
 * Nothing is filled without the click. Never invents a sentence.
 */

import { tr } from "./i18n.js";

export const FINISH_READING_ATTR = "data-rcd-finish-reading";
const MAX_READINGS = 12;

/**
 * @param {Array<Record<string, unknown>>} paramRows RCD¹ draft rows (descriptor.paramRows)
 * @returns {Array<{ statement: string, source: string, page: string }>}
 */
export function finishReadings(paramRows) {
  const out = [];
  const seen = new Set();
  for (const r of Array.isArray(paramRows) ? paramRows : []) {
    if (String(r?.parameter || "").trim() !== "finish_schedule") continue;
    const statement = String(r?.statement || r?.evidence_snippet || "").trim();
    if (!statement || seen.has(statement)) continue;
    seen.add(statement);
    out.push({
      statement,
      source: String(r?.rel_path || r?.source_ref || r?.doc_id || "").trim().split("/").pop() || "",
      page: String(r?.page_number || r?.page || "").trim(),
    });
    if (out.length >= MAX_READINGS) break;
  }
  return out;
}

const _ROOM_ROW_RE = /^(.+?) — (.+)$/;
const _SURFACE_RE = /\b(FLOOR|WALL|CEILING|SKIRTING|BASE)\s*:\s*([^·]+)/gi;

/**
 * Per-room readings from the schedule rows the vacuum read
 * (`finishes.room_finish` = "GUESTROOM KING — FLOOR: TF-02 · WALL: PT-01 / FB-07 · CEILING: PT-03").
 * @param {Array<Record<string, unknown>>} paramRows
 * @returns {Array<{ room: string, floor: string, wall: string, ceiling: string, source: string, page: string }>}
 */
export function roomReadings(paramRows) {
  const out = [];
  const seen = new Set();
  for (const r of Array.isArray(paramRows) ? paramRows : []) {
    if (String(r?.parameter || "").trim() !== "room_finish") continue;
    const m = _ROOM_ROW_RE.exec(String(r?.value || "").trim());
    if (!m) continue;
    const room = m[1].trim();
    if (!room || seen.has(room)) continue;
    const surfaces = { floor: "", wall: "", ceiling: "" };
    for (const sm of m[2].matchAll(_SURFACE_RE)) {
      const k = sm[1].toLowerCase();
      const v = sm[2].trim();
      if (k === "floor" || k === "wall" || k === "ceiling") surfaces[k] = v;
    }
    if (!surfaces.floor && !surfaces.wall && !surfaces.ceiling) continue;
    seen.add(room);
    out.push({
      room,
      ...surfaces,
      source: String(r?.rel_path || r?.source_ref || r?.doc_id || "").trim().split("/").pop() || "",
      page: String(r?.page_number || r?.page || "").trim(),
    });
    if (out.length >= 24) break;
  }
  return out;
}

/**
 * Paint the per-room table; each room's button calls `onUseRoom({ floor, wall, ceiling, room })`.
 * Returns null when there are no rooms — no empty card.
 */
export function mountRoomReadings(host, rooms, opts = {}) {
  if (!host || !Array.isArray(rooms) || !rooms.length) return null;
  const doc = opts.document || host.ownerDocument || document;
  let box = host.querySelector("[data-rcd-room-readings]");
  if (!box) {
    box = doc.createElement("div");
    box.setAttribute("data-rcd-room-readings", "1");
    box.className = "rcd-room-readings";
    box.style.cssText = "margin:8px 0;padding:6px 8px;border:1px dashed #3a4250;border-radius:6px;font-size:var(--lux-fs-sm, 0.875rem)";
    host.appendChild(box);
  }
  box.replaceChildren();
  const title = doc.createElement("div");
  title.style.cssText = "color:var(--lux-text-muted, #9aa1ad);margin-bottom:4px";
  title.textContent = tr("What the schedule says per room ({n}) — one click fills floor · wall · ceiling for the selected row; edit after").replace("{n}", String(rooms.length));
  box.appendChild(title);
  const table = doc.createElement("table");
  table.className = "versions-table";
  table.style.cssText = "width:100%;font-size:inherit";
  const thead = doc.createElement("thead");
  const hr = doc.createElement("tr");
  for (const h of [tr("Room"), tr("Floor"), tr("Wall"), tr("Ceiling"), ""]) {
    const th = doc.createElement("th");
    th.textContent = h;
    hr.appendChild(th);
  }
  thead.appendChild(hr);
  table.appendChild(thead);
  const tbody = doc.createElement("tbody");
  for (const r of rooms) {
    const trEl = doc.createElement("tr");
    trEl.dataset.roomReading = r.room;
    for (const v of [r.room, r.floor || "—", r.wall || "—", r.ceiling || "—"]) {
      const td = doc.createElement("td");
      td.textContent = v;
      trEl.appendChild(td);
    }
    const td = doc.createElement("td");
    const use = doc.createElement("button");
    use.type = "button";
    use.className = "luxon-pathway-btn";
    use.dataset.roomUse = r.room;
    use.textContent = tr("Use for selected row →");
    use.title = [r.source, r.page ? `p.${r.page}` : ""].filter(Boolean).join(" · ") || tr("Read from the finish schedule");
    use.addEventListener("click", () => {
      try {
        opts.onUseRoom?.(r);
      } catch {
        /* the form owns the failure face */
      }
    });
    td.appendChild(use);
    trEl.appendChild(td);
    tbody.appendChild(trEl);
  }
  table.appendChild(tbody);
  box.appendChild(table);
  return box;
}

/**
 * Paint the list; each row's button calls `onUse(statement)`.
 * Returns null (paints nothing) when there is nothing read — no empty card.
 * @param {HTMLElement} host
 * @param {ReturnType<typeof finishReadings>} readings
 * @param {{ onUse: (statement: string) => void, document?: Document, focusedRuleLabel?: () => string }} opts
 */
export function mountFinishReading(host, readings, opts = {}) {
  if (!host || !Array.isArray(readings) || !readings.length) return null;
  const doc = opts.document || host.ownerDocument || document;
  let box = host.querySelector(`[${FINISH_READING_ATTR}]`);
  if (!box) {
    box = doc.createElement("div");
    box.setAttribute(FINISH_READING_ATTR, "1");
    box.className = "rcd-finish-reading";
    box.style.cssText = "margin:8px 0;padding:6px 8px;border:1px dashed #3a4250;border-radius:6px;font-size:var(--lux-fs-sm, 0.875rem)";
    host.appendChild(box);
  }
  box.replaceChildren();
  const title = doc.createElement("div");
  title.style.cssText = "color:var(--lux-text-muted, #9aa1ad);margin-bottom:4px";
  title.textContent = tr("What the schedule says ({n}) — a reading; your rule stays yours").replace("{n}", String(readings.length));
  box.appendChild(title);
  const list = doc.createElement("ul");
  list.style.cssText = "list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:3px";
  for (const r of readings) {
    const li = doc.createElement("li");
    li.dataset.finishReadingRow = "1";
    li.style.cssText = "display:flex;gap:6px;align-items:baseline";
    const text = doc.createElement("span");
    text.textContent = r.statement;
    text.title = [r.source, r.page ? `p.${r.page}` : ""].filter(Boolean).join(" · ");
    const where = doc.createElement("span");
    where.style.cssText = "color:var(--lux-text-muted, #9aa1ad);white-space:nowrap";
    where.textContent = [r.source, r.page ? `p.${r.page}` : ""].filter(Boolean).join(" · ");
    const use = doc.createElement("button");
    use.type = "button";
    use.className = "luxon-pathway-btn";
    use.dataset.finishUse = "1";
    use.textContent = tr("Use for the focused rule →");
    use.title = tr("Copies this sentence into the ceiling / wall / floor rule you last touched (wall when none). Edit it after.");
    use.addEventListener("click", () => {
      try {
        opts.onUse?.(r.statement);
      } catch {
        /* the form owns the failure face */
      }
    });
    li.append(text, where, use);
    list.appendChild(li);
  }
  box.appendChild(list);
  return box;
}

export default { FINISH_READING_ATTR, finishReadings, mountFinishReading, mountRoomReadings, roomReadings };
