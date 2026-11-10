/**
 * MDCC Field Notes — public landing helpers.
 * Same-origin /v1. No invented contacts. Tags label the list, not a different issue.
 */

export const FIELD_NOTES_STATUS = "/v1/field-notes/status";
export const FIELD_NOTES_SUBSCRIBE = "/v1/field-notes/subscribe";
export const FIELD_NOTES_POSTS = "/v1/field-notes/posts";
export const FIELD_NOTES_CALENDAR = "/v1/field-notes/calendar";
export const INTEREST_TAGS = [
  "hotel",
  "resort",
  "fnb",
  "marine",
  "specifier",
  "designer",
  "developer",
];

/**
 * @param {Record<string, string>} raw
 * @returns {{ ok: true, payload: Record<string, string> } | { ok: false, error: string }}
 */
export function validateSubscribe(raw) {
  const name = String(raw.name || "").trim();
  const work_email = String(raw.work_email || "").trim();
  const company = String(raw.company || "").trim();
  const role = String(raw.role || "").trim();
  const city = String(raw.city || "").trim();
  const interest = String(raw.interest || "").trim();
  const website = String(raw.website || "").trim();
  // Honeypot trips are silent no-ops (empty error) — never coach a bot.
  if (website) return { ok: false, error: "" };
  if (!name || !company || !role || !city) {
    return { ok: false, error: "Name, company, role, and city are required." };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(work_email)) {
    return { ok: false, error: "Use a work email." };
  }
  if (!INTEREST_TAGS.includes(interest)) {
    return { ok: false, error: "Pick one interest tag." };
  }
  return {
    ok: true,
    payload: { name, work_email, company, role, city, interest, website: "" },
  };
}

function $(id) {
  return document.getElementById(id);
}

function setMsg(el, text, kind) {
  if (!el) return;
  el.textContent = text;
  el.dataset.kind = kind || "";
}

export async function loadFieldNotesLanding(doc = document) {
  const statusEl = doc.getElementById("fn-status");
  const postsEl = doc.getElementById("fn-posts");
  const form = doc.getElementById("fn-form");
  const msg = doc.getElementById("fn-msg");
  let status = { enabled: false, mail_ready: false, reason: "" };
  try {
    const res = await fetch(FIELD_NOTES_STATUS);
    status = await res.json();
  } catch {
    setMsg(
      statusEl,
      "Gateway not reachable from this host. The live list is on www.mdcc.online/notes.",
      "warn",
    );
    return;
  }
  if (!status.enabled) {
    setMsg(
      statusEl,
      status.reason
        ? `List is not open yet (${status.reason}). Posts below still read.`
        : "List is not open yet. Posts below still read.",
      "warn",
    );
  } else if (!status.mail_ready) {
    setMsg(
      statusEl,
      "List is open. Outbound mail is off — after you drop the address, confirm on this page.",
      "ok",
    );
  } else {
    setMsg(statusEl, "List is open. Confirm from the email when it arrives.", "ok");
  }

  try {
    const res = await fetch(FIELD_NOTES_POSTS);
    const data = await res.json();
    if (postsEl && Array.isArray(data.posts)) {
      postsEl.replaceChildren();
      for (const post of data.posts) {
        const art = doc.createElement("article");
        art.className = "post";
        art.id = post.slug;
        const img = doc.createElement("img");
        img.src = post.image;
        img.alt = post.image_alt || "";
        const h = doc.createElement("h3");
        h.textContent = post.title;
        const lead = doc.createElement("p");
        lead.textContent = post.lead;
        const more = doc.createElement("pre");
        more.className = "body";
        more.textContent = post.body || "";
        const cta = doc.createElement("p");
        cta.className = "cta";
        cta.textContent = post.cta || "";
        art.append(img, h, lead, more, cta);
        postsEl.append(art);
      }
    }
  } catch {
    if (postsEl) postsEl.textContent = "Posts not available from this host.";
  }

  // Editorial calendar — public, already served by the gateway. Titles only;
  // dates are targets, not promises. Absent element or endpoint = skip.
  const calEl = doc.getElementById("fn-calendar");
  if (calEl) {
    try {
      const res = await fetch(FIELD_NOTES_CALENDAR);
      const data = await res.json();
      const items = Array.isArray(data.calendar) ? data.calendar : [];
      if (items.length) {
        calEl.replaceChildren();
        const h = doc.createElement("h3");
        h.textContent = "Coming up";
        calEl.append(h);
        const ul = doc.createElement("ul");
        for (const item of items) {
          const li = doc.createElement("li");
          const when = String(item.when || item.date || "").slice(0, 10);
          li.textContent = when
            ? `${when} — ${item.title || ""}`
            : String(item.title || "");
          ul.append(li);
        }
        calEl.append(ul);
      }
    } catch {
      /* calendar is optional on the public page */
    }
  }

  if (!form) return;
  if (msg && !msg.getAttribute("aria-live")) msg.setAttribute("aria-live", "polite");
  const btn = form.querySelector("button[type='submit'], button");
  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    if (btn && btn.disabled) return;
    const fd = new FormData(form);
    const raw = Object.fromEntries(fd.entries());
    const checked = validateSubscribe(raw);
    if (!checked.ok) {
      if (checked.error) setMsg(msg, checked.error, "err");
      return;
    }
    if (!status.enabled) {
      setMsg(msg, "List is not open yet. Do not invent a side channel.", "err");
      return;
    }
    if (btn) btn.disabled = true;
    let stored = false;
    try {
      const res = await fetch(FIELD_NOTES_SUBSCRIBE, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(checked.payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMsg(
          msg,
          res.status === 429
            ? "Too many attempts — try again in a minute."
            : data.detail || "Subscribe failed.",
          "err",
        );
        return;
      }
      stored = true;
      setMsg(msg, data.message || "Stored.", "ok");
      const notes = doc.createElement("a");
      notes.href = "/notes";
      notes.textContent = "Read Field Notes";
      notes.className = "confirm";
      msg.append(doc.createTextNode(" "), notes);
    } catch {
      setMsg(msg, "Gateway not reachable.", "err");
    } finally {
      // Stored once = stays locked (no double subscribe). Errors re-enable.
      if (btn && !stored) btn.disabled = false;
    }
  });
}

// notes.html boots this. Do not auto-run on import — the operator landing also imports validateSubscribe.
