/**
 * See corridor chips — mesh + dry. Loaded after Open, not on the entry graph.
 */
export function paintSeeLeaves(doc, mesh, hudP) {
  const sceneIds = mesh && Array.isArray(mesh.sceneIds) ? mesh.sceneIds : undefined;
  void import("./viewer_climb_mesh_read.js")
    .then((m) => m.paintSeeMeshChip(doc, mesh))
    .catch(() => {});
  void import("./viewer_climb_pick.js")
    .then((m) => {
      const glance = doc.getElementById("scene_proposal_glance");
      m.paintSeePickChip(doc, { unmatched: glance && glance.dataset.sceneProposal === "unmatched" });
    })
    .catch(() => {});
  Promise.resolve(hudP)
    .catch(() => {})
    .then(() => import("./viewer_climb_dry.js"))
    .then((m) => m.paintSeeDryChipFromState(doc, { sceneIds }))
    .catch(() => {});
}
