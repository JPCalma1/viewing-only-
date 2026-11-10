export function createDrawerPanelLoader(importer) {
  let inflight = null;
  return () => {
    return inflight || (inflight = Promise.resolve().then(importer).catch((error) => {
      inflight = null;
      throw error;
    }));
  };
}

export const loadDrawerPanelModules = createDrawerPanelLoader(() => import("./drawer_panel_modules.js"));
