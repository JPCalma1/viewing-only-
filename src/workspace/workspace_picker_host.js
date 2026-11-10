/** Picker host — injected deps, lazy picker. main.js only lends closures. */
import { workspaceBidPrefix } from "./workspace_bid_prefix.js";

import { adoptPullPrefix } from "../bid_upload_bind_context.js";

function _readPrefix(fn) {
  try {
    return String((typeof fn === "function" ? fn() : "") || "").trim();
  } catch {
    return "";
  }
}

/** Active bid, manifest key, picker name, or the Add Files draft — never an Open stamp. */
export function pullPrefixForHost(deps, doc) {
  const documentRef = doc || deps.document || (typeof document !== "undefined" ? document : null);
  const panel = documentRef?.getElementById?.("bid_panel") || null;
  const typed = String(documentRef?.querySelector?.("[data-workspace-pull-bid-name]")?.value || "").trim();
  const active = workspaceBidPrefix(() => _readPrefix(deps.getPrefix || deps.keyPrefix));
  return adoptPullPrefix(panel, { active, typed, commit: deps.commit !== false }).prefix;
}

function _deltaRow(r) {
  const id = String((r && (r.id || r.itemId)) || "").trim();
  const name = String((r && r.name) || id);
  return { entry: { itemId: id, name }, live: { id, name, kind: "file" } };
}

/** Bid GET /delta body → picker banner. Null ⇒ host falls back to getItem. */
function pickerDeltaFromBid(body) {
  if (!body || typeof body !== "object") return null;
  const reason = String(body.reason || "").trim();
  if (reason && reason !== "unread") return null;
  const rows = (key) => (body[key] || []).map(_deltaRow).filter((r) => r.entry.itemId);
  const unknown = rows("unknown");
  if (reason === "unread") {
    return {
      revised: [],
      superseded: [],
      removed: [],
      unknown,
      unchanged: [],
      changedCount: 0,
      unknownCount: unknown.length,
      via: "delta",
    };
  }
  const revised = [...rows("new"), ...rows("changed")];
  const removed = rows("gone");
  return {
    revised,
    superseded: [],
    removed,
    unknown,
    unchanged: [],
    changedCount: revised.length + removed.length,
    unknownCount: unknown.length,
    via: "delta",
  };
}

/** GET /v1/bids/{prefix}/sharepoint/delta. Null on miss — never invents gone. */
async function loadBidSharepointDelta(prefix, fetchImpl) {
  if (typeof fetchImpl !== "function") return null;
  const pfx = String(prefix || "").replace(/^\/+|\/+$/g, "") || "_";
  try {
    const r = await fetchImpl(`/v1/bids/${pfx}/sharepoint/delta`);
    if (!r || !r.ok) return null;
    return pickerDeltaFromBid(await r.json());
  } catch {
    return null;
  }
}

export async function openWorkspacePickerHost(onPull, deps) {
  try {
    const [pickerMod, provider] = await Promise.all([
      import("./workspace_picker.js"),
      deps.getProvider(),
    ]);
    const session = deps.getSession();
    const getPrefix = () => pullPrefixForHost({ ...deps, commit: false });
    const picker = pickerMod.createWorkspacePicker({
      provider,
      session,
      getPrefix,
      notify: (...args) => deps.notify?.(...args),
      loadDelta: async () => {
        try {
          const prefix = getPrefix();
          let fetchImpl = deps.deltaFetch;
          if (typeof fetchImpl !== "function") {
            try {
              fetchImpl = pickerMod.bidDeltaFetch;
            } catch {
              fetchImpl = undefined;
            }
          }
          const fromBid = await loadBidSharepointDelta(prefix, fetchImpl);
          if (fromBid) return fromBid;
          const { readBidPulledManifest, diffEntries, lookupFailureMarker } = await import("./pulled_manifest.js");
          const manifest = await readBidPulledManifest({ prefix, fetchImpl });
          if (!manifest.length) return null;
          // Fallback only when the bid has no token. A throttle is "unknown",
          // never "removed" — only a 404 says the file is gone (P2 hop 1).
          const live = await Promise.all(
            manifest.map((e) => provider.getItem(e.itemId).catch((err) => lookupFailureMarker(e.itemId, err))),
          );
          return diffEntries(manifest, live.filter(Boolean));
        } catch {
          return null;
        }
      },
      onConnect: () => {
        try {
          deps.publish("workspace:connected", { provider: "sharepoint", workspaceId: session?.workspaceId || "" });
        } catch {
          /* bus best-effort */
        }
      },
      onPull: async (selected) => {
        try {
          pullPrefixForHost(deps);
          const pool = await import("./workspace_pull_pool.js");
          const withContent = await pool.pullSelectionWithHonesty(selected, (id) => provider.getItem(id), {
            ...deps.pullHooks(),
            direct: { provider, getPrefix },
          });
          if (withContent.some((it) => it && it.serverTransferred)) {
            if (typeof onPull === "function") onPull(withContent);
            return;
          }
          const lineage = await import("./pull_lineage.js");
          await lineage.notePullLineageAndSignals(withContent, {
            loadCatalogue: () => deps.loadCatalogue(),
            keyPrefix: getPrefix(),
            notify: (...args) => deps.notify(...args),
          });
          if (typeof onPull === "function") onPull(withContent);
        } catch (e) {
          deps.noteFriction("integration_fail:sharepoint_pull", "bid_upload");
          throw e; // the picker stays open and says why (field 2026-09-07: it used to close on silence)
        }
      },
    });
    picker.open();
    try {
      const place = await import("../tuesday_rail_volume_place.js");
      place.dismissGuidance(deps.document || (typeof document !== "undefined" ? document : null));
    } catch {
      /* one dialog: the picker. Guidance dismiss is best-effort */
    }
    return picker;
  } catch (e) {
    (deps.warn || console.warn)("[luxon-workspace] picker failed to open:", e);
    return null;
  }
}

