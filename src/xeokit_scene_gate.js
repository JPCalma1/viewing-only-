/**
 * TARGET_STATE P5 T2 — when the xeokit engine may load.
 *
 * The 1.6 MB chunk is a scene cost. Cold landing and sign-in have no
 * ?manifest= / ?xkt= / ?gltf= (guest demo sets rawManifest). Public
 * guests never reach main() (`haltForPublicGuest`).
 */

/**
 * @param {{ rawManifest?: string, rawXkt?: string, rawGltf?: string }} [q]
 * @returns {boolean} true when a scene URL was requested
 */
export function shouldLoadXeokitEngine({ rawManifest = "", rawXkt = "", rawGltf = "" } = {}) {
  return (
    Boolean(String(rawManifest || "").trim()) ||
    Boolean(String(rawXkt || "").trim()) ||
    Boolean(String(rawGltf || "").trim())
  );
}
