/**
 * Governed send-back — write one artefact into the connected workspace.
 *
 * Extracted from ``main.js`` so the host can shrink and so a truncated
 * Graph ``findByName`` cannot fall through to overwrite. The catch used
 * to say "non-destructive" and then ``putItem`` defaulted to overwrite.
 */

/**
 * @param {unknown} err
 * @returns {boolean}
 */
export function isTruncatedFindError(err) {
  return /truncated/i.test(String(err && err.message ? err.message : err || ""));
}

import { selectBidPrefix } from "../state/prefix_selector.js";
import { resolveSendBackFolder, writeSendBackDest } from "../send_back_dest.js";
import { bidContext } from "../state/stores.js";

/**
 * @param {{ name?: string, contentText?: string }} artifact
 * @param {{
 *   getProvider: () => Promise<object>,
 *   notify?: (kind: string, msg: string, extra?: object) => void,
 *   publish?: (type: string, payload: object) => void,
 *   openConflict?: (opts: object) => Promise<"overwrite"|"keep-both"|"cancel">,
 *   prefix?: string,
 * }} hooks
 * @returns {Promise<object|null>}
 */
export async function sendBackToWorkspace(artifact, hooks) {
  if (!hooks || typeof hooks.getProvider !== "function") {
    throw new Error("sendBackToWorkspace requires getProvider");
  }
  const provider = await hooks.getProvider();
  const a = artifact && typeof artifact === "object" ? artifact : {};
  const name = String(a.name || "AEP AI export.txt");
  const contentText = String(a.contentText || "");
  let prefix = String(hooks.prefix || "").trim();
  if (!prefix) {
    try {
      prefix = selectBidPrefix();
    } catch {
      prefix = "";
    }
  }
  let folder = "lib-models-data";
  try {
    folder = String((await resolveSendBackFolder(provider, prefix)) || folder);
  } catch {
    /* keep the fallback */
  }

  let mode = "";
  try {
    if (typeof provider.findByName === "function") {
      const existing = await provider.findByName(folder, name);
      if (existing) {
        const openConflict =
          hooks.openConflict ||
          (await import("./conflict_dialog.js")).openConflictDialog;
        const choice = await openConflict({ name, existing });
        if (choice === "cancel") return null;
        mode = choice === "overwrite" ? "overwrite" : "keep-both";
      }
    }
  } catch (err) {
    // findByName now throws on Graph list_truncated. Falling through to
    // overwrite used to clobber a buried same-name file. keep-both is
    // the non-destructive write the host comment already promised.
    try {
      hooks.notify?.(
        "warning",
        isTruncatedFindError(err)
          ? "SharePoint find: folder list was truncated — remaining siblings were not searched. Sending as keep-both so a buried same-name file is not overwritten."
          : "SharePoint find failed — sending as keep-both so an existing file is not overwritten.",
        { source: "workspace_send_back" },
      );
    } catch {
      /* toast is advisory */
    }
    mode = "keep-both";
  }

  const item = await provider.putItem(
    folder,
    { name, sizeBytes: contentText.length, contentText },
    mode ? { mode } : undefined,
  );
  try {
    hooks.publish?.("workspace:files_pushed", {
      count: 1,
      source: "sharepoint",
      itemId: item.id,
      name: item.name,
      conflictResolved: mode || "",
    });
  } catch {
    /* bus best-effort */
  }
  if (prefix && item) {
    writeSendBackDest(prefix, folder);
  }
  return mode ? { ...item, conflictResolved: mode } : item;
}

