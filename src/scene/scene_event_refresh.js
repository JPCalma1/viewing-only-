/**
 * NS-231. A scene notice on the one bid-event stream refreshes the mesh.
 * Any other frame, including a climb note, leaves the mesh on the As of now button.
 */

export function sceneFrameWantsRefresh(event, prefix) {
  const want = String(prefix || "").replace(/^\/+|\/+$/g, "");
  const got = String((event && event.prefix) || "").replace(/^\/+|\/+$/g, "");
  if (!want || got !== want) return false;
  const journeys = event && Array.isArray(event.journeys) ? event.journeys : [];
  return journeys.indexOf("scene") !== -1;
}

export function bindSceneMeshRefresh({ subscribe, topic, getPrefix, refresh }) {
  return subscribe(topic, (event) => {
    const current = typeof getPrefix === "function" ? getPrefix() : "";
    if (sceneFrameWantsRefresh(event, current)) refresh();
  });
}
