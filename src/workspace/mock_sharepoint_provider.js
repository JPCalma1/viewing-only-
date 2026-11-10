/**
 * MockSharePointProvider — a convincing simulated MDCC tenant (pure).
 *
 * Implements the WorkspaceFileProvider contract (workspace_provider.js) over an
 * in-memory tree that mirrors how a real SharePoint site looks to Microsoft
 * Graph: a handful of document libraries (Graph "drives") on a project site,
 * each with folders + files carrying real construction artefacts — tender
 * drawings, specs, an IFC model, a BOQ — including a SUPERSEDED revision so the
 * document-control teaching step has something genuine to point at.
 *
 * Why a mock that mirrors Graph exactly: only the file *source* is simulated.
 * Selected files route through the REAL ingest + decide loop + signals, so the
 * orchestration the journey exercises is real. When the server-side Graph
 * provider lands later, it drops in behind the same contract with no UI change.
 *
 * Pure + deterministic: no DOM, no fetch. The clock is injected (`now`) and
 * only used to timestamp write-backs; seed timestamps are fixed so tests and
 * the picker render stably. Methods are async (return Promises) to match Graph.
 */
import { ITEM_KIND, normalizeItem } from "./workspace_provider.js";

const HOST = "https://mdcc.sharepoint.com/sites/tower-a";
const SITE = "MDCC — Tower A Fit-out";

function webUrl(...parts) {
  return [HOST, ...parts.map((p) => encodeURIComponent(String(p)))].join("/");
}

/**
 * The seed tenant. Each node is a folder or file with a parent (a library id or
 * a folder id). Libraries are the roots (Graph drives). Kept as plain data so
 * `reset()` can rebuild a clean tree.
 */
function seedNodes() {
  return [
    // --- Library: Tender Drawings ---
    {
      id: "fld-arch",
      parentId: "lib-tender-drawings",
      kind: "folder",
      name: "Architectural",
    },
    {
      id: "fld-struct",
      parentId: "lib-tender-drawings",
      kind: "folder",
      name: "Structural",
    },
    // Field shape 2026-09-07 (a client folder): one subfolder the signed-in
    // person cannot open. Listing it answers like Graph does — HTTP 403 — so
    // the folder-entire pull walk must survive it and name it, not vanish.
    {
      id: "fld-restricted",
      parentId: "lib-tender-drawings",
      kind: "folder",
      name: "Client Confidential (restricted)",
      restricted: true,
    },
    {
      id: "file-site-plan",
      parentId: "lib-tender-drawings",
      kind: "file",
      name: "Site Plan.dwg",
      sizeBytes: 2_340_000,
      modified: "2026-04-18T09:12:00Z",
      revisionTag: "Rev A",
      status: "current",
    },
    {
      id: "file-a101-c",
      parentId: "fld-arch",
      kind: "file",
      name: "A-101 Floor Plan - Level 1.pdf",
      sizeBytes: 1_180_000,
      modified: "2026-05-22T14:40:00Z",
      revisionTag: "Rev C",
      status: "current",
    },
    {
      // The superseded twin — same drawing, older revision. The docs step
      // teaches that Luxon tracks which revision is live.
      id: "file-a101-b",
      parentId: "fld-arch",
      kind: "file",
      name: "A-101 Floor Plan - Level 1 (Rev B).pdf",
      sizeBytes: 1_120_000,
      modified: "2026-03-30T11:05:00Z",
      revisionTag: "Rev B",
      status: "superseded",
      supersededById: "file-a101-c",
    },
    {
      id: "file-a102",
      parentId: "fld-arch",
      kind: "file",
      name: "A-102 Floor Plan - Level 2.pdf",
      sizeBytes: 1_205_000,
      modified: "2026-05-22T14:41:00Z",
      revisionTag: "Rev A",
      status: "current",
    },
    {
      id: "file-s201",
      parentId: "fld-struct",
      kind: "file",
      name: "S-201 Foundation Plan.pdf",
      sizeBytes: 980_000,
      modified: "2026-05-10T08:20:00Z",
      revisionTag: "Rev A",
      status: "current",
    },
    // Field shape (FEED_GATE.md FW-5): a DXF exported without drawing units.
    // Process refuses it at the door; the pull says so on the row first.
    {
      id: "file-s202-unitless",
      parentId: "fld-struct",
      kind: "file",
      name: "S-202 Setting Out (no units).dxf",
      sizeBytes: 210_000,
      modified: "2026-05-11T08:20:00Z",
      revisionTag: "Rev A",
      status: "current",
      contentText: "0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1027\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n0\nENDSEC\n0\nEOF\n",
    },
    {
      // An image living inside a drawings folder — proves the Image Bank pulls
      // reference imagery from anywhere in the same workspace, not just its own
      // library. Shares the A-101 doc id so it pairs with the parts-bank match.
      id: "file-a101-render",
      parentId: "fld-arch",
      kind: "file",
      name: "A-101 Lobby Render.png",
      sizeBytes: 1_640_000,
      modified: "2026-05-22T15:02:00Z",
      revisionTag: "Rev C",
      status: "current",
    },

    // --- Library: Specifications ---
    {
      id: "file-spec-03",
      parentId: "lib-specs",
      kind: "file",
      name: "Division 03 - Concrete.docx",
      sizeBytes: 540_000,
      modified: "2026-04-02T16:30:00Z",
      revisionTag: "Rev B",
      status: "current",
    },
    {
      id: "file-spec-09",
      parentId: "lib-specs",
      kind: "file",
      name: "Division 09 - Finishes.pdf",
      sizeBytes: 720_000,
      modified: "2026-04-02T16:31:00Z",
      revisionTag: "Rev A",
      status: "current",
    },

    // --- Library: Models & Data ---
    {
      id: "file-ifc-towera",
      parentId: "lib-models-data",
      kind: "file",
      name: "Tower A.ifc",
      sizeBytes: 48_700_000,
      modified: "2026-05-25T10:00:00Z",
      revisionTag: "v4",
      status: "current",
    },
    {
      id: "file-boq",
      parentId: "lib-models-data",
      kind: "file",
      name: "BOQ - Tender Issue.xlsx",
      sizeBytes: 310_000,
      modified: "2026-05-19T13:15:00Z",
      revisionTag: "Rev A",
      status: "current",
    },
    {
      id: "file-quantities",
      parentId: "lib-models-data",
      kind: "file",
      name: "Quantities Take-off.csv",
      sizeBytes: 96_000,
      modified: "2026-05-19T13:16:00Z",
      revisionTag: "",
      status: "current",
    },

    // --- Library: Reference Images (the Image Bank's home library) ---
    {
      id: "img-facade-east",
      parentId: "lib-ref-images",
      kind: "file",
      name: "Facade - East Elevation Render.png",
      sizeBytes: 2_210_000,
      modified: "2026-05-24T09:30:00Z",
      revisionTag: "Rev B",
      status: "current",
    },
    {
      id: "img-lobby-mockup",
      parentId: "lib-ref-images",
      kind: "file",
      name: "Lobby Finish Mockup.webp",
      sizeBytes: 880_000,
      modified: "2026-05-21T17:45:00Z",
      revisionTag: "Rev A",
      status: "current",
    },
    {
      id: "img-curtain-detail",
      parentId: "lib-ref-images",
      kind: "file",
      name: "Curtain Wall Mullion Detail.svg",
      sizeBytes: 64_000,
      modified: "2026-05-20T12:10:00Z",
      revisionTag: "Rev A",
      status: "current",
    },
    {
      id: "img-site-photo",
      parentId: "lib-ref-images",
      kind: "file",
      name: "Site Photo - North Boundary.jpg",
      sizeBytes: 3_050_000,
      modified: "2026-05-12T08:05:00Z",
      revisionTag: "",
      status: "current",
    },
    {
      // A second image that pairs with A-101 (the render lives in Architectural)
      // so the parts bank shows "2 images" for that drawing — proof the bank
      // aggregates reference imagery from across the whole workspace.
      id: "img-a101-reception",
      parentId: "lib-ref-images",
      kind: "file",
      name: "A-101 Reception Desk Detail.svg",
      sizeBytes: 72_000,
      modified: "2026-05-23T10:15:00Z",
      revisionTag: "Rev C",
      status: "current",
    },
    {
      id: "img-a102-ceiling",
      parentId: "lib-ref-images",
      kind: "file",
      name: "A-102 Reflected Ceiling Render.jpg",
      sizeBytes: 1_980_000,
      modified: "2026-05-22T16:20:00Z",
      revisionTag: "Rev A",
      status: "current",
    },
    {
      id: "img-s201-iso",
      parentId: "lib-ref-images",
      kind: "file",
      name: "S-201 Rebar Cage Render.png",
      sizeBytes: 2_460_000,
      modified: "2026-05-11T09:40:00Z",
      revisionTag: "Rev A",
      status: "current",
    },
  ];
}

/** The libraries (Graph drives) on the project site. */
function seedLibraries() {
  return [
    {
      id: "lib-tender-drawings",
      name: "Tender Drawings",
      siteName: SITE,
      webUrl: webUrl("Tender Drawings"),
    },
    {
      id: "lib-specs",
      name: "Specifications",
      siteName: SITE,
      webUrl: webUrl("Specifications"),
    },
    {
      id: "lib-models-data",
      name: "Models & Data",
      siteName: SITE,
      webUrl: webUrl("Models & Data"),
    },
    {
      id: "lib-ref-images",
      name: "Reference Images",
      siteName: SITE,
      webUrl: webUrl("Reference Images"),
    },
  ];
}

// Folders first, then files; each group alphabetical by name. Stable order for
// the picker + deterministic tests.
function sortChildren(a, b) {
  if (a.kind !== b.kind) return a.kind === ITEM_KIND.FOLDER ? -1 : 1;
  return String(a.name).localeCompare(String(b.name));
}

/**
 * Create a mock SharePoint provider.
 *
 * @param {{ now?: () => number }} [opts]
 * @returns {{
 *   listLibraries: () => Promise<object[]>,
 *   listFolder: (folderId: string) => Promise<object[]>,
 *   getItem: (itemId: string) => Promise<object|null>,
 *   putItem: (folderId: string, file: object) => Promise<object>,
 *   reset: () => void,
 * }}
 */
export function createMockSharePointProvider({ now } = {}) {
  const clock = typeof now === "function" ? now : () => Date.now();

  /** @type {Map<string, object>} */
  let nodes;
  /** @type {Map<string, object>} */
  let libraries;
  let putSeq;

  function reset() {
    nodes = new Map(seedNodes().map((n) => [n.id, { ...n }]));
    libraries = new Map(seedLibraries().map((l) => [l.id, { ...l }]));
    putSeq = 0;
  }
  reset();

  // Compute a breadcrumb path for provenance: "Tender Drawings/Architectural".
  function pathOf(parentId) {
    const parts = [];
    let cur = parentId;
    const guard = new Set();
    while (cur && !guard.has(cur)) {
      guard.add(cur);
      if (libraries.has(cur)) {
        parts.unshift(libraries.get(cur).name);
        break;
      }
      const node = nodes.get(cur);
      if (!node) break;
      parts.unshift(node.name);
      cur = node.parentId;
    }
    return parts.join("/");
  }

  function libraryIdOf(parentId) {
    let cur = parentId;
    const guard = new Set();
    while (cur && !guard.has(cur)) {
      guard.add(cur);
      if (libraries.has(cur)) return cur;
      const node = nodes.get(cur);
      if (!node) return "";
      cur = node.parentId;
    }
    return "";
  }

  // Project a stored node to the normalized item shape + the navigation /
  // provenance extras the picker + ingest need (parentId, libraryId, path).
  function project(node) {
    const base = normalizeItem({
      id: node.id,
      name: node.name,
      kind: node.kind,
      sizeBytes: node.sizeBytes,
      modified: node.modified,
      revisionTag: node.revisionTag,
      webUrl: node.webUrl || webUrl(pathOf(node.parentId), node.name),
      status: node.status,
      mimeType: node.mimeType,
    });
    return {
      ...base,
      parentId: node.parentId,
      libraryId: libraryIdOf(node.parentId),
      path: pathOf(node.parentId),
      supersededById: node.supersededById || "",
    };
  }

  // Find a file child of `folderId` with a case-insensitive name match — the
  // collision check the send-back conflict flow needs.
  function findChildByName(folderId, name) {
    const id = String(folderId || "");
    const target = String(name || "").trim().toLowerCase();
    if (!target) return null;
    for (const n of nodes.values()) {
      if (
        n.parentId === id &&
        n.kind === "file" &&
        String(n.name).trim().toLowerCase() === target
      ) {
        return n;
      }
    }
    return null;
  }

  // "Rev 3" -> "Rev 4"; "v4" -> "v5"; otherwise start a numeric series. Used
  // when an overwrite supersedes an existing file in place.
  function bumpRevision(tag) {
    const m = /^(.*?)(\d+)\s*$/.exec(String(tag || ""));
    if (m) return `${m[1]}${Number(m[2]) + 1}`;
    return "Rev 2";
  }

  // "Plan.pdf" -> "Plan (1).pdf" -> "Plan (2).pdf" … so keep-both never clobbers.
  function disambiguateName(folderId, name) {
    const raw = String(name || "");
    const dot = raw.lastIndexOf(".");
    const base = dot > 0 ? raw.slice(0, dot) : raw;
    const ext = dot > 0 ? raw.slice(dot) : "";
    let i = 1;
    let candidate = `${base} (${i})${ext}`;
    while (findChildByName(folderId, candidate)) {
      i += 1;
      candidate = `${base} (${i})${ext}`;
    }
    return candidate;
  }

  // Deterministic synthesized content so getItem() yields something to stage
  // through the ingest path without any binary fixtures.
  function contentFor(item) {
    const story = [
      `# ${item.name}`,
      `Source: SharePoint (mock) — ${item.path}`,
      `Revision: ${item.revisionTag || "n/a"} (${item.status || "current"})`,
      `Web: ${item.webUrl}`,
      "",
      "This is simulated content for the MDCC workspace integration journey.",
    ].join("\n");
    // The feed gate (FEED_GATE.md) reads bytes, so healthy mock files carry the
    // real header their type would have — a mock PDF is a PDF, a mock STEP is a STEP.
    const ext = String(item.name || "").split(".").pop().toLowerCase();
    const p21Comment = `/* ${story.replace(/\*\//g, "* /")} */\n`; // ISO 10303-21 comment — the story rides inside a real header
    if (ext === "pdf") return `%PDF-1.7\n1 0 obj << /Type /Font /Subtype /Type1 >> endobj\n% ${story.replace(/\n/g, "\n% ")}\n`;
    if (ext === "step" || ext === "stp") {
      return `ISO-10303-21;\n${p21Comment}HEADER;\nFILE_DESCRIPTION(('${item.name}'),'2;1');\nFILE_SCHEMA(('AUTOMOTIVE_DESIGN'));\nENDSEC;\nDATA;\n#10=(LENGTH_UNIT()NAMED_UNIT(*)SI_UNIT(.MILLI.,.METRE.));\nENDSEC;\nEND-ISO-10303-21;\n`;
    }
    if (ext === "ifc") {
      return `ISO-10303-21;\n${p21Comment}HEADER;\nFILE_DESCRIPTION(('ViewDefinition [CoordinationView]'),'2;1');\nFILE_NAME('${item.name}','2026-05-01',(''),(''),'','','');\nFILE_SCHEMA(('IFC4'));\nENDSEC;\nDATA;\n#1=IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.);\nENDSEC;\nEND-ISO-10303-21;\n`;
    }
    if (ext === "dxf") {
      const comments = story.split("\n").map((l) => `999\n${l}`).join("\n"); // group 999 = DXF comment
      return `${comments}\n0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1027\n9\n$INSUNITS\n70\n4\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n0\nENDSEC\n0\nEOF\n`;
    }
    if (ext === "csv") return `item,description,qty,unit\n1,${item.name.replace(/\.csv$/i, "")},120,m2\n# ${story.replace(/\n/g, " · ")}\n`;
    return story;
  }

  // Stable hue from an id so each mock image gets a distinct, repeatable colour.
  function hueFor(seed) {
    let h = 0;
    const s = String(seed || "");
    for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) % 360;
    return h;
  }

  function escXml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  // A renderable, deterministic SVG data URL for an image item — no binary
  // fixtures, no DOM, no base64 (URI-encoded so it works in any engine). The
  // real Graph provider returns `contentBlob`/`contentDataUrl` instead; the
  // Image Bank's cache consumes either, so the UI is provider-agnostic.
  function imageDataUrlFor(item) {
    const hue = hueFor(item.id || item.name);
    const hue2 = (hue + 40) % 360;
    const label = escXml(String(item.name || "image").replace(/\.[^.]+$/, ""));
    const rev = item.revisionTag ? escXml(item.revisionTag) : "";
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200" viewBox="0 0 320 200">` +
      `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">` +
      `<stop offset="0" stop-color="hsl(${hue} 58% 44%)"/>` +
      `<stop offset="1" stop-color="hsl(${hue2} 52% 24%)"/>` +
      `</linearGradient></defs>` +
      `<rect width="320" height="200" fill="url(#g)"/>` +
      `<rect x="8" y="8" width="304" height="184" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="1.5"/>` +
      `<text x="160" y="98" fill="#ffffff" font-family="system-ui,Segoe UI,sans-serif" font-size="16" font-weight="600" text-anchor="middle">${label}</text>` +
      (rev
        ? `<text x="160" y="124" fill="rgba(255,255,255,0.82)" font-family="system-ui,Segoe UI,sans-serif" font-size="12" text-anchor="middle">${rev}</text>`
        : "") +
      `</svg>`;
    return `data:image/svg+xml,${encodeURIComponent(svg)}`;
  }

  return {
    listLibraries() {
      return Promise.resolve(
        [...libraries.values()].map((l) => ({
          id: l.id,
          name: l.name,
          siteName: l.siteName,
          webUrl: l.webUrl,
          kind: "library",
          itemCount: [...nodes.values()].filter((n) => n.parentId === l.id)
            .length,
        })),
      );
    },

    listFolder(folderId) {
      const id = String(folderId || "");
      if (nodes.get(id)?.restricted) {
        return Promise.reject(
          new Error(`Microsoft Graph /drives/${id}/items/children HTTP 403: accessDenied`),
        );
      }
      const children = [...nodes.values()]
        .filter((n) => n.parentId === id)
        .map(project)
        .sort(sortChildren);
      return Promise.resolve(children);
    },

    getItem(itemId) {
      const node = nodes.get(String(itemId || ""));
      if (!node) return Promise.resolve(null);
      const item = project(node);
      if (item.kind === ITEM_KIND.FILE) {
        item.contentText = node.contentText ?? contentFor(item);
        // Image items also carry a renderable data URL so the Image Bank can
        // paint a thumbnail with zero extra round-trips (low latency).
        if (item.category === "image") {
          item.contentDataUrl = imageDataUrlFor(item);
        }
      }
      return Promise.resolve(item);
    },

    /** Project the existing same-name file in a folder, or null. Optional in
     * the contract; the send-back conflict flow uses it when present. */
    findByName(folderId, name) {
      const node = findChildByName(folderId, name);
      return Promise.resolve(node ? project(node) : null);
    },

    /**
     * Simulated governed write-back. Adds a file under `folderId` and returns
     * the normalized item (with a fresh revision + timestamp), mirroring a
     * Graph `PUT /content`. Throws if the target folder/library is unknown.
     *
     * Conflict handling via `opts.mode` when a same-name file already exists:
     *   - "overwrite": replace it in place, bumping its revision (a new
     *     governed version of the same document).
     *   - "keep-both": write a disambiguated copy ("name (1).ext").
     * With no mode, a fresh name writes a new file (as before) and a collision
     * defaults to the non-destructive keep-both.
     */
    putItem(folderId, file, opts = {}) {
      const id = String(folderId || "");
      if (!libraries.has(id) && !nodes.has(id)) {
        return Promise.reject(
          new Error(`MockSharePoint: unknown target folder "${id}"`),
        );
      }
      const f = file && typeof file === "object" ? file : {};
      const requestedName = String(f.name || `AEP AI export ${putSeq + 1}.txt`);
      const sizeBytes = Math.max(0, Number(f.sizeBytes) || 0);
      const mode = opts && typeof opts.mode === "string" ? opts.mode : "";
      const existing = findChildByName(id, requestedName);

      if (existing && mode === "overwrite") {
        existing.sizeBytes = sizeBytes;
        existing.modified = new Date(clock()).toISOString();
        existing.revisionTag = bumpRevision(existing.revisionTag);
        existing.status = "current";
        delete existing.supersededById;
        return Promise.resolve(project(existing));
      }

      const name = existing ? disambiguateName(id, requestedName) : requestedName;
      putSeq += 1;
      const node = {
        id: `mock-up-${putSeq}`,
        parentId: id,
        kind: "file",
        name,
        sizeBytes,
        modified: new Date(clock()).toISOString(),
        revisionTag: "Rev 1",
        status: "current",
      };
      nodes.set(node.id, node);
      return Promise.resolve(project(node));
    },

    source: "mock",
    reset,
  };
}

