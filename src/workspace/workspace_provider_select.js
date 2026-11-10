/**
 * Workspace provider selection — one place that decides whose SharePoint
 * the picker browses. Founder design: per-employee first.
 *
 *   1. `?workspace=mock`   → practice tenant (demo / tests), always.
 *   2. Signed in with a Microsoft account → DELEGATED Graph (the employee's
 *      own OneDrive + followed sites; their sign-in is the permission).
 *      A delegated miss never falls through to the gateway app.
 *   3. No Microsoft account + gateway proxy enabled → gateway Graph
 *      (shared-bearer / ops allowlist). `?workspace=gateway` still forces it.
 *   4. Otherwise → practice (mock), honestly labeled by the picker.
 *
 * `?workspace=gateway` / `?workspace=delegated` force a lane for debugging.
 * Dependency-injected so it unit-tests without dynamic imports or MSAL.
 */

/**
 * @param {{
 *   search?: string,
 *   loadDelegated: () => Promise<{ isDelegatedWorkspaceAvailable: () => boolean, createDelegatedGraphProvider: () => object }>,
 *   loadGateway: () => Promise<{ isGraphWorkspaceAvailable: () => Promise<{enabled: boolean, writeEnabled: boolean}>, createGraphSharePointProvider: () => object }>,
 *   loadMock: () => Promise<{ createMockSharePointProvider: () => object }>,
 *   notify?: (kind: string, message: string) => void,
 * }} deps
 * @returns {Promise<object>} a WorkspaceFileProvider
 */
export async function selectWorkspaceProvider(deps) {
  const say = (msg) => {
    try {
      deps.notify?.("info", msg);
    } catch {
      /* advisory */
    }
  };
  const forced = (() => {
    try {
      return new URLSearchParams(String(deps.search || "")).get("workspace") || "";
    } catch {
      return "";
    }
  })();

  // JB-1b (ARTIFACT_JAILBREAKS.md): when both live lanes fail, the mock
  // fallback must not be silent — remember WHY so the fallback can say it
  // and the Chat workspace doctor can read it.
  let liveBlock = "";
  if (forced !== "mock") {
    // Per-employee lane first — the founder design: log in, see YOUR files.
    if (forced === "delegated" || forced === "" || forced === "gateway") {
      if (forced !== "gateway") {
        try {
          const d = await deps.loadDelegated();
          if (d.isDelegatedWorkspaceAvailable()) {
            say(
              "Workspace: your Microsoft account (OneDrive + followed sites). Read-only send-back.",
            );
            return d.createDelegatedGraphProvider();
          }
        } catch (e) {
          liveBlock = String((e && e.message) || e);
          // Signed-in Graph miss — never the more-privileged gateway app.
        }
      }
      const skipGateway = Boolean(liveBlock) && forced !== "gateway";
      if (!skipGateway) {
        try {
          const g = await deps.loadGateway();
          const status = await g.isGraphWorkspaceAvailable();
          if (status.enabled) {
            say(
              status.writeEnabled
                ? "Workspace: connected to your live SharePoint (via the gateway). Send-back is enabled."
                : "Workspace: connected to your live SharePoint (via the gateway). Read-only — send-back is switched off on this gateway.",
            );
            return g.createGraphSharePointProvider();
          }
          liveBlock = status.reason || "gateway SharePoint proxy is switched off";
        } catch (e) {
          liveBlock = String((e && e.message) || e);
        }
      }
    }
  }
  const m = await deps.loadMock();
  if (forced !== "mock" && liveBlock) {
    try {
      const { classifyWorkspaceFailure, noteWorkspaceTruth } = await import("./workspace_truth.js");
      const failure = classifyWorkspaceFailure(liveBlock);
      noteWorkspaceTruth({ lane: "practice", ok: false, failure });
      // A guest with no platform connection gets practice files by design —
      // only speak when a live lane was genuinely expected and blocked.
      if (failure.id !== "gateway_not_connected") {
        say(`Practice files only — your live SharePoint could not be reached. ${failure.face}`);
        const f = await import("../friction_evidence.js");
        f.noteFriction(`integration_fail:sharepoint_fallback_${failure.id}`, "workspace_select");
      }
    } catch {
      /* honesty side hook — never blocks the fallback itself */
    }
  }
  return m.createMockSharePointProvider();
}

