/** Plain-language HTTP/network failures — title · detail · action. */
export function describeEndpoint(url) {
  const u = String(url || "");
  if (!u) return "";
  // Order matters: most-specific first.
  if (/\/scene(\?|$)/.test(u) || /\/scene\//.test(u)) return "the 3D scene";
  if (/\/manifest(\?|$)/.test(u)) return "this bid's manifest";
  if (/\/proposals\/metrics/.test(u)) return "the crystallization metrics";
  if (/\/proposals\//.test(u) || /\/proposals(\?|$)/.test(u)) return "the proposals";
  if (/\/decisions?\b/.test(u)) return "the decisions";
  if (/\/deliverables\b/.test(u)) return "the deliverables";
  if (/\/versions\b/.test(u)) return "the version list";
  if (/\/files\b/.test(u)) return "the file list";
  if (/\/uploads?\//.test(u) || /\/uploads?(\?|$)/.test(u)) return "the upload";
  if (/\/orchestrator\//.test(u)) return "the orchestrator run";
  if (/\/parameters\//.test(u)) return "the parameters";
  if (/\/bids(\?|$)/.test(u) || /\/bids\//.test(u)) return "this bid";
  if (/\/projects(\?|$)/.test(u)) return "the project list";
  if (/\.xkt(\?|$)/.test(u)) return "the 3D model";
  if (/\.(csv|json)(\?|$)/.test(u)) return "this data file";
  return "";
}

/**
 * Whether a 404 on this endpoint is an *optional feature not enabled
 * for this publish* (so we soften to info), vs. a genuine miss.
 *
 * The manifest contract advertises some artifacts that may legitimately
 * 404 (e.g. pdf table rows when the toggle is off, metrics before any
 * decision lands). Those should read as "not available for this bid",
 * not a red error.
 */
export function isOptionalFeature(url) {
  const u = String(url || "");
  return (
    /pdf[_-]?table[_-]?rows/i.test(u) ||
    /proposals\/metrics/.test(u) ||
    /\/pdf-trace\b/.test(u) ||
    /\/viewer-notes\b/.test(u) ||
    /\/step-decisions\b/.test(u) ||
    isBackgroundRead(u) ||
    /\/metrics(\?|$)/.test(u)
  );
}

/**
 * Phase 5: optional telemetry/config routes (any method) — transient 5xx or a
 * dropped socket never earns a banner, and a 404 means a flag is off or the
 * gateway is older, never "not part of this publish". The caller owns its
 * empty state.
 * @param {string} [url]
 */
export function isBackgroundRead(url) {
  return /\/v1\/(presence\/heartbeat|friction\/(events|summary)|cost-meter\/config|chat\/tools|orchestrator\/profile-map)\b/.test(
    String(url || ""),
  );
}

/**
 * Background reads whose 404 means "this flag is off" or "nothing is
 * bound yet". The caller already paints that state. A toast would say
 * "Not found" for a probe the operator did not ask for, and a late
 * response would refill the list after Clear all.
 * @param {string} [url]
 * @param {string} [method]
 */
export function isSilentProbeMiss(url, method = "GET") {
  if (String(method || "GET").toUpperCase() !== "GET") return false;
  let path = "";
  try {
    path = new URL(String(url || ""), "http://localhost").pathname;
  } catch {
    path = String(url || "").split("?")[0];
  }
  path = path.replace(/\/+$/, "") || "/";
  return (
    path === "/v1/friction/summary" ||
    path === "/v1/cost-meter/config" ||
    path === "/metrics" ||
    path === "/v1/vendors" ||
    path === "/v1/vendors/me" ||
    path === "/v1/workspace/sharepoint/status"
  );
}

/**
 * Map an HTTP failure (or network error with status 0) to a friendly
 * `{ level, title, detail, action }`.
 *
 * @param {object} input
 * @param {number} input.status      HTTP status; 0 means network/CORS failure.
 * @param {string} [input.url]       the request URL (for endpoint naming).
 * @param {string} [input.statusText] optional server status text.
 * @param {string} [input.error]     optional thrown-error message (status 0).
 * @returns {{level: "info"|"warning"|"error", title: string, detail: string, action: ""|"retry"|"signin"|"reload"}}
 */
/**
 * Pull the server's named reason out of an error string carrying a FastAPI
 * body (`… HTTP 400: {"detail":"…"}`). Empty when there is none — the
 * generic copy stays for truly anonymous failures.
 * @param {string} errText
 * @returns {string}
 */
export function extractServerDetail(errText) {
  const raw = String(errText || "");
  const jsonMatch = raw.match(/\{.*"detail"\s*:\s*"((?:[^"\\]|\\.)*)"/);
  if (jsonMatch) {
    try {
      return JSON.parse(`"${jsonMatch[1]}"`).slice(0, 200);
    } catch {
      return jsonMatch[1].slice(0, 200);
    }
  }
  const plain = raw.match(/HTTP \d{3}:\s*([^{][^\n]{3,200})/);
  return plain ? plain[1].trim().slice(0, 200) : "";
}

/** Silent info result — a fresh object per call (callers may mutate it). */
const _quiet = () => ({ level: "info", title: "", detail: "", action: "" });

export function humanizeHttpError({ status, url, statusText, error, method } = {}) {
  const code = Number(status) || 0;
  const thing = describeEndpoint(url);
  const onThing = thing ? ` loading ${thing}` : "";
  const ofThing = thing ? ` for ${thing}` : "";
  const errText = String(error || statusText || "");

  // Network / CORS / offline — fetch rejected before any response.
  if (code === 0) {
    // An abort, or a dropped socket on an optional background read, is info —
    // not a "Can't reach the server" banner; the caller paints its own state.
    // Phase 6: a READ's own deadline ("signal timed out", TimeoutError) is the
    // caller's timeout too — Versions says "The project list timed out" with
    // Retry; it is not a dropped connection. A write (POST/PUT/…) that times out
    // still notifies: its caller may not paint a state of its own.
    const isRead = /^(GET|HEAD)$/i.test(String(method || "GET"));
    if (/\babort(ed)?\b/i.test(errText) || isOptionalFeature(url)) return _quiet();
    if (isRead && /\btimed out\b|TimeoutError/i.test(errText)) return _quiet();
    const looksOffline =
      /failed to fetch|networkerror|load failed|ERR_NETWORK/i.test(errText);
    const looksCors = /cors/i.test(errText);
    return {
      level: "error",
      title: "Can't reach the server",
      detail: looksCors
        ? "The request was blocked by the browser (CORS). If this persists, the storage/CDN origin needs to allow this site — tell your administrator."
        : looksOffline
          ? "Your connection dropped or the server is unreachable. Check your internet and try again."
          : "The request didn't complete. Check your connection and try again.",
      action: "retry",
    };
  }

  if (code === 401) {
    return {
      level: "warning",
      title: "Your session expired",
      detail: "You've been signed out (or your session timed out). Sign in again to continue — your place is saved.",
      action: "signin",
    };
  }

  if (code === 403) {
    // Presigned Spaces PUT / expired policy — not a project ACL denial.
    if (
      /Spaces HTTP|EntityTooSmall|AccessDenied|presign|Policy condition|post policy/i.test(
        errText,
      )
    ) {
      return {
        level: "warning",
        title: "Upload link expired",
        detail:
          "The temporary storage upload link timed out (common on large batches). Click Upload & Process again — this is not a role/ACL denial.",
        action: "",
      };
    }
    if (/prefix_out_of_root/i.test(errText)) {
      return {
        level: "warning",
        title: "Bid name needs the luxon/ storage root",
        detail:
          "Use a short bid name like pilot-1 — the app stores it under luxon/mdcc/ so Versions can see it. If you typed a full path, it must start with luxon/mdcc/. Ask a project admin if you are still blocked.",
        action: "",
      };
    }
    if (/insufficient_class/i.test(errText)) {
      return {
        level: "warning",
        title: "This action needs a different role class",
        detail:
          "You're signed in, but this step is owned by another cluster (e.g. Design Director or Procurement). Ask your project admin to assign the right role class — or continue with browse-only steps until then.",
        action: "",
      };
    }
    if (/insufficient_role/i.test(errText)) {
      return {
        level: "warning",
        title: "Your account can browse — this step needs a higher role",
        detail:
          "Signed in successfully. Upload, approve, or admin actions need operator / approver / admin on this project. Ask an administrator to add you in the project ACL (or keep OPENCLAW_DEFAULT_AUTH_ROLE=operator for pilots).",
        action: "",
      };
    }
    return {
      level: "warning",
      title: "You don't have access",
      detail: `You're signed in, but your account can't open${ofThing || " this"}. Ask a project administrator to grant you access — this is a role/ACL setting, not a broken upload.`,
      action: "",
    };
  }

  if (code === 404) {
    if (isSilentProbeMiss(url, method) || isBackgroundRead(url)) return _quiet();
    if (isOptionalFeature(url)) {
      return {
        level: "info",
        title: "Not available for this bid",
        detail: `${thing ? capitalize(thing) : "This feature"} hasn't been generated for this bid yet. Nothing is broken — it just isn't part of this publish.`,
        action: "",
      };
    }
    return {
      level: "warning",
      title: "Not found",
      detail: `We couldn't find${ofThing || " what you asked for"}. It may have been moved, withdrawn, or not published yet. Try reloading or pick another bid.`,
      action: "reload",
    };
  }

  if (code === 409) {
    return {
      level: "warning",
      title: "Someone got there first",
      detail: "This changed while you were working on it (another operator, or a newer version). Reload to see the latest, then try again.",
      action: "reload",
    };
  }

  if (code === 413) {
    return {
      level: "warning",
      title: "File too large",
      detail: "That upload is over the size limit for this server. Split it into smaller files or ask your administrator to raise the cap.",
      action: "",
    };
  }

  if (code === 402) {
    return {
      level: "warning",
      title: "AI credits need topping up",
      // Provider-neutral — the upstream is an env choice; never name a vendor.
      detail:
        "The live AI provider returned Payment Required (402) — its account has run out of credit. Ask an admin to top up the provider's billing — free SOS walk chips (What's next?) still work without credits.",
      action: "",
    };
  }

  if (code === 429) {
    return {
      level: "warning",
      title: "Too many requests",
      detail: "The server is rate-limiting to stay healthy. Wait a few seconds and try again.",
      action: "retry",
    };
  }

  if (code >= 500) {
    // Transient 5xx on an optional background read downgrades to info —
    // never a "Server hiccup" banner for a probe the operator did not run.
    if (isOptionalFeature(url)) return _quiet();
    return {
      level: "error",
      title: "Server hiccup",
      detail: `Something went wrong on the server${onThing}. This is usually temporary — wait a moment and try again. If it keeps happening, send the request id to your administrator.`,
      action: "retry",
    };
  }

  if (code >= 400) {
    // AI-provider config rejections (field 2026-08-27: z.ai 1211/1214
    // "modelCode does not exist" painted as raw JSON at the operator).
    // These are ADMIN problems — say so, and say what still works.
    if (/"code"\s*:\s*"12(11|14)"|modelCode/i.test(String(errText || ""))) {
      return {
        level: "warning",
        title: "AI configuration problem",
        detail:
          "The AI provider rejected the request's configuration (model code). This is an administrator fix, not something you typed. Local answers (what's next, the board, SharePoint, RCD) still work free — type \"help\" to see them.",
        action: "",
      };
    }
    // Other 4xx — be honest but still actionable. Field UAT: the server's
    // NAMED reason (FastAPI {"detail": ...}) was being discarded here, so
    // "rel_path segment … contains disallowed characters" painted as a
    // generic wall. Surface it — the reason IS the fix.
    const named = extractServerDetail(errText);
    const tail = named || String(statusText || "").trim();
    return {
      level: "warning",
      title: "That didn't work",
      detail: `The server rejected the request${onThing}${tail ? ` — ${tail}` : ""}. ${named ? "Fix that and try again." : "Check what you entered and try again."}`,
      action: "retry",
    };
  }

  // Non-error status routed here by mistake — keep it quiet.
  return {
    level: "info",
    title: "",
    detail: "",
    action: "",
  };
}

/**
 * Compose the single-line toast string the shell notification channel
 * renders, from a humanized error. Keeps the meta (status/url/request_id)
 * intact so the notification center can still show the technical detail
 * on expand.
 *
 * @returns {{ level: string, msg: string }}
 */
export function toastForHttpError({ status, url, statusText, error, requestId, method } = {}) {
  const h = humanizeHttpError({ status, url, statusText, error, method });
  if (!h.title && !h.detail) {
    return { level: h.level, msg: "" };
  }
  const msg = h.detail ? `${h.title} — ${h.detail}` : h.title;
  return { level: h.level, msg };
}

/**
 * Turn an arbitrary thrown Error / message string (from a code path
 * that doesn't go through the fetch wrap — e.g. an XMLHttpRequest
 * upload, or a config guard) into one plain, actionable sentence.
 *
 * Recognizes:
 *   - an embedded HTTP status code ("Spaces HTTP 403: …", "HTTP 500"),
 *   - common network phrasing ("network error", "failed to fetch"),
 *   - the "not configured" guard,
 * and otherwise echoes the message with a gentle "try again" tail.
 *
 * @param {unknown} error
 * @param {object} [opts]
 * @param {string} [opts.action]  short verb for context, e.g. "uploading".
 * @param {boolean} [opts.short]  return a concise phrase (no long detail
 *        / "try again" tail) for space-constrained sinks like a hint
 *        strip. The full form is for dedicated status lines.
 * @returns {string}
 */
export function friendlyErrorLine(error, opts = {}) {
  const raw = error instanceof Error ? error.message : String(error ?? "");
  const short = !!opts.short;
  const ctx = opts.action ? ` while ${opts.action}` : "";
  if (!raw) {
    return short
      ? "No named cause — open Settings"
      : `The last action${ctx} returned no named cause. Open Chat → Settings and confirm Service URL, then try again — or Request reprocess.`;
  }

  if (/not configured/i.test(raw)) {
    return short
      ? "Not connected — open Settings"
      : "The connection to the server isn't set up yet. Open Settings and check the gateway URL, then try again.";
  }
  if (/aborted/i.test(raw)) {
    return short ? "Cancelled" : `The action${ctx} was cancelled.`;
  }
  const m = raw.match(/\b(\d{3})\b/);
  if (m) {
    const h = humanizeHttpError({ status: Number(m[1]), url: "", error: raw });
    if (h.title) {
      if (short) return h.title;
      return h.detail ? `${h.title} — ${h.detail}` : h.title;
    }
  }
  if (/failed to fetch|network ?error|networkerror|load failed/i.test(raw)) {
    if (/openclaw\.|settings|service url/i.test(raw)) {
      return short
        ? "Wrong Service URL — open Settings"
        : `Couldn't reach the server${ctx}. Open Chat → Settings and set Service URL to this site (https://www.mdcc.online) — not an openclaw.* host.`;
    }
    return short
      ? "Can't reach the server"
      : `Couldn't reach the server${ctx}. Check your connection and try again. If it keeps failing, open Chat → Settings and confirm Service URL is this site.`;
  }
  // Unknown: echo trimmed.
  const trimmed = raw.length > 160 ? `${raw.slice(0, 160)}…` : raw;
  if (short) return capitalize(trimmed);
  return `${capitalize(trimmed)}${/[.!?]$/.test(trimmed) ? "" : "."} Please try again.`;
}

function capitalize(s) {
  const t = String(s || "");
  return t ? t[0].toUpperCase() + t.slice(1) : t;
}

export default {
  describeEndpoint,
  isOptionalFeature,
  humanizeHttpError,
  toastForHttpError,
  friendlyErrorLine,
};
