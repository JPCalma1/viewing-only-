/**
 * Session arm: a SharePoint server Pull just landed in the bid package.
 *
 * Leftover Process after Open must not re-lock Versions. A PDF-notes
 * server transfer already lifts leftover. A vendor / STEP / CAD Pull
 * is the same new Pull — files are already on Spaces; Process must
 * become the next click. Local queue still uses Upload & Process.
 * Never invents a Pull. Never auto-Process.
 */

let _newPullStagedServer = false;

export function armNewPullStagedServer() {
  _newPullStagedServer = true;
}

export function peekNewPullStagedServer() {
  return _newPullStagedServer;
}

export function takeNewPullStagedServer() {
  const was = _newPullStagedServer;
  _newPullStagedServer = false;
  return was;
}

export function resetNewPullStagedServer() {
  _newPullStagedServer = false;
}
