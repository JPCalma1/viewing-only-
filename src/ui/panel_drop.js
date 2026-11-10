/**
 * Panel-level drag-and-drop target (UAT: "dragging a file showed nothing" and
 * "the drop box is too small to hit").
 *
 * Makes a WHOLE panel accept file drops, not just its dashed drop zone:
 * dragging anywhere over the panel adds `draggingClass` (the zone's CSS swaps
 * in a "Release to add the files" prompt), and a single bubbling drop handler
 * hands the DataTransfer to `onDrop` exactly once — whether the drop lands on
 * the zone or beside it. A depth counter stops dragenter/dragleave pairs from
 * child elements from flickering the state.
 *
 * Used by the Bid Upload and Archive panels; keep them on this one helper so
 * the drag UX can't drift between the two.
 */
export function installPanelDropTarget({ panelEl, dropZone = null, draggingClass, onDrop }) {
  if (!panelEl || typeof onDrop !== "function") return;

  // Direct hover feedback on the dashed zone itself.
  if (dropZone) {
    dropZone.addEventListener("dragover", (ev) => {
      ev.preventDefault();
      dropZone.classList.add("dragover");
    });
    dropZone.addEventListener("dragleave", () => dropZone.classList.remove("dragover"));
    // NOTE: no dropzone-level "drop" handler — the panel-level handler below
    // catches drops on the zone too (bubbling), so files are queued once.
  }

  let depth = 0;
  panelEl.addEventListener("dragenter", (ev) => {
    if (!ev.dataTransfer) return;
    ev.preventDefault();
    depth += 1;
    panelEl.classList.add(draggingClass);
  });
  panelEl.addEventListener("dragover", (ev) => {
    // preventDefault marks the panel as a valid drop target; without it the
    // browser navigates to the dropped file instead of firing "drop".
    ev.preventDefault();
  });
  panelEl.addEventListener("dragleave", () => {
    depth = Math.max(0, depth - 1);
    if (depth === 0) panelEl.classList.remove(draggingClass);
  });
  panelEl.addEventListener("drop", (ev) => {
    ev.preventDefault();
    depth = 0;
    panelEl.classList.remove(draggingClass);
    dropZone?.classList.remove("dragover");
    onDrop(ev.dataTransfer);
  });
}
