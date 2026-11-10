/**
 * Image Bank — the visual sibling of the parts bank, embedded as the "Images"
 * tab of the Components panel so the two banks sit together neatly.
 *
 * It lists reference imagery (renders, photos, mockups, detail sketches) pulled
 * from the SAME workspace that feeds the parts bank, as a thumbnail grid, and
 * lets an operator reference an image into the build three ways:
 *   - "Use in build"  — stage a client-local All-Ingest row in this session
 *                       (not on the bid until Add Files / upload).
 *   - "Cite"          — drop a markdown citation into the LLM Feedback box / AI.
 *   - "Copy link"     — copy that citation to the clipboard for anywhere else.
 *
 * Low latency by construction: discovery lists workspace items (metadata only,
 * no pixels); each thumbnail's renderable URL is resolved lazily as its tile
 * scrolls into view and memoised by item id in `workspace/image_cache.js`, so
 * re-opening the tab or re-referencing an image costs nothing.
 *
 * Embeddable + provider-agnostic: it renders into a host element and talks to
 * the workspace only through injected callbacks, so it unit-tests against fakes
 * and the real Microsoft Graph provider drops in with no change here.
 */
import { tr } from "./i18n.js";
import {
  buildImageBank,
  dedupeImages,
  filterImages,
  imageReferenceChip,
  imagesForDoc as imagesForDocModel,
  indexImages,
  sortImages,
  toBankImage,
} from "./workspace/image_bank.js";
import {
  fillImageBankEmpty,
  markImageBankUnwired,
} from "./image_bank_connect.js";

const STYLE_ID = "luxon-image-bank-styles";

const CSS = `.image-bank-root{display:flex;flex-direction:column;gap:.5rem;min-height:0;flex:1}.image-bank-toolbar{display:flex;flex-wrap:wrap;gap:.4rem;align-items:center}.image-bank-search{flex:1 1 160px;min-width:120px;background:#15171d;color:#e6e8ee;border:1px solid #3a3f4b;border-radius:6px;padding:.32rem .5rem;font-size:var(--lux-fs-xs,0.8rem)}.image-bank-sort{background:#15171d;color:#cdd2dd;border:1px solid #3a3f4b;border-radius:6px;padding:.3rem .4rem;font-size:var(--lux-fs-xs,0.8rem)}.image-bank-status{color:#99a0ad;font-size:var(--lux-fs-xs,0.8rem);min-height:1em}.image-bank-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:.55rem;overflow:auto;padding-bottom:.4rem;align-content:start}.image-bank-tile{display:flex;flex-direction:column;background:#14161c;border:1px solid #2c313c;border-radius:8px;overflow:hidden;min-width:0}.image-bank-tile.is-superseded{opacity:.62}.image-bank-thumb{position:relative;aspect-ratio:16/10;background:#0e1014 center/cover no-repeat;display:block;width:100%;border:0}.image-bank-thumb img{width:100%;height:100%;object-fit:cover;display:block}.image-bank-thumb-skeleton{width:100%;height:100%;background:linear-gradient(100deg,#161922 30%,#20242f 50%,#161922 70%)}.image-bank-rev{position:absolute;top:6px;right:6px;background:rgba(0,0,0,.6);color:#fff;font-size:var(--lux-fs-xs,0.8rem);padding:1px 6px;border-radius:999px}.image-bank-meta{padding:.4rem .5rem .3rem;display:flex;flex-direction:column;gap:2px;min-width:0}.image-bank-name{font-size:var(--lux-fs-xs,0.8rem);color:#e6e8ee;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.image-bank-sub,.image-bank-lightbox-sub{font-size:var(--lux-fs-xs,0.8rem);color:#8b92a0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.image-bank-group{grid-column:1/-1;display:flex;align-items:center;gap:.45rem;margin:.15rem 0 0;font-size:var(--lux-fs-xs,0.8rem);font-weight:600;letter-spacing:.02em;color:#99a0ad;text-transform:uppercase}.image-bank-group::after{content:"";flex:1 1 auto;height:1px;background:#2c313c}.image-bank-group-count{font-weight:500;text-transform:none;color:var(--lux-text-faint,#8a9099)}.image-bank-doc{align-self:flex-start;margin-top:2px;font-size:var(--lux-fs-xs,0.8rem);color:#cdbcf0;background:#2b2740;border:1px solid #4b3f73;border-radius:999px;padding:1px 7px;cursor:pointer}.image-bank-doc:hover{background:#382f52;color:#e7ddff}.image-bank-filter{display:flex;align-items:center;gap:.45rem;font-size:var(--lux-fs-xs,0.8rem);color:#cdbcf0;background:#221f33;border:1px solid #4b3f73;border-radius:6px;padding:.3rem .5rem}.image-bank-filter-clear{margin-left:auto;cursor:pointer;background:transparent;color:#cdd2dd;border:1px solid #4b3f73;border-radius:5px;padding:1px 8px;font-size:var(--lux-fs-xs,0.8rem)}.image-bank-filter-clear:hover{background:#2e2a42;color:#fff}.image-bank-actions{display:flex;gap:.3rem;padding:.3rem .45rem .5rem;flex-wrap:wrap}.image-bank-btn{flex:1 1 auto;cursor:pointer;font-size:var(--lux-fs-xs,0.8rem);background:#1d212b;color:#cdd2dd;border:1px solid #3a3f4b;border-radius:5px;padding:.26rem .3rem}.image-bank-btn:hover{background:#262b37}.image-bank-btn--primary{background:#2a3550;border-color:#3d5180;color:#dbe5ff}.image-bank-btn--primary:hover{background:#324063}.image-bank-empty{color:#99a0ad;font-size:var(--lux-fs-xs,0.8rem);padding:.6rem .2rem;line-height:1.45}.image-bank-empty .image-bank-btn{flex:0 0 auto;margin-top:.5rem;max-width:220px}.image-bank-lightbox{position:fixed;inset:0;z-index:1200;display:none;align-items:center;justify-content:center;padding:4vmin;background:rgba(6,8,12,.82)}.image-bank-lightbox.is-open{display:flex}.image-bank-lightbox-panel{display:flex;flex-direction:column;gap:.55rem;max-width:min(880px,92vw);max-height:90vh;background:#14161c;border:1px solid #2c313c;border-radius:12px;padding:.85rem;overflow:auto;box-shadow:0 24px 64px rgba(0,0,0,.55)}.image-bank-lightbox-head{display:flex;align-items:baseline;gap:.6rem}.image-bank-lightbox-title{font-size:var(--lux-fs-sm,0.875rem);color:#e6e8ee;font-weight:600;flex:1 1 auto;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.image-bank-lightbox-close{flex:0 0 auto;cursor:pointer;background:#1d212b;color:#cdd2dd;border:1px solid #3a3f4b;border-radius:6px;padding:.18rem .5rem;font-size:var(--lux-fs-sm,0.875rem);line-height:1}.image-bank-lightbox-close:hover{background:#262b37;color:#fff}.image-bank-lightbox-fig{margin:0;background:#0e1014;border-radius:8px;overflow:hidden;display:flex;align-items:center;justify-content:center;min-height:120px}.image-bank-lightbox-fig img{width:100%;height:auto;max-height:64vh;object-fit:contain;display:block}.image-bank-lightbox-actions{display:flex;gap:.4rem;flex-wrap:wrap}.image-bank-lightbox-actions .image-bank-btn{flex:0 0 auto;min-width:96px}`;

function ensureStyles(doc) {
  if (!doc || doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = CSS;
  (doc.head || doc.documentElement).appendChild(style);
}

function el(doc, tag, opts = {}) {
  const node = doc.createElement(tag);
  if (opts.text != null) node.textContent = opts.text;
  if (opts.cls) node.className = opts.cls;
  if (opts.title) node.title = opts.title;
  if (opts.attrs) for (const [k, v] of Object.entries(opts.attrs)) node.setAttribute(k, v);
  return node;
}

/**
 * Mount the Image Bank into a host element.
 *
 * @param {object} opts
 * @param {HTMLElement} opts.host                       container to render into
 * @param {() => Promise<object[]>} [opts.discoverImages] workspace image items
 * @param {(itemId: string) => Promise<string>} [opts.resolveThumb] cached URL
 * @param {(onPull: (items: object[]) => void) => void} [opts.onOpenPicker]
 * @param {(chip: object) => void} [opts.onUseInBuild]  stage a session-local All-Ingest row
 * @param {(chip: object) => void} [opts.onCite]        cite into feedback / AI
 * @param {(kind: string, msg: string, meta?: object) => void} [opts.notify]
 * @param {Document} [opts.doc]
 * @param {Window} [opts.win]
 */
export function mountImageBank(opts = {}) {
  const host = opts.host;
  const doc = opts.doc || (typeof document !== "undefined" ? document : null);
  const win = opts.win || (typeof window !== "undefined" ? window : null);
  if (!host || !doc) return { dispose() {}, refresh() {}, addImages() {} };

  ensureStyles(doc);
  host.innerHTML = "";

  let images = [];
  let query = "";
  let sortBy = "name";
  // Exact controlling-drawing filter ("A-101"): set by clicking an image's
  // pairing chip, or driven from the parts bank ("show me A-101's imagery").
  let docFilter = "";
  let discovered = false;
  let observer = null;
  let lbCurrent = null;

  const root = el(doc, "div", { cls: "image-bank-root" });

  // Toolbar: search + sort + add-from-SharePoint.
  const toolbar = el(doc, "div", { cls: "image-bank-toolbar" });
  const search = el(doc, "input", {
    cls: "image-bank-search",
    attrs: { type: "search", placeholder: "Search images, drawing id, revision…", "aria-label": "Search images" },
  });
  const sortSel = el(doc, "select", { cls: "image-bank-sort", attrs: { "aria-label": "Sort images" } });
  for (const [val, label] of [["name", "Name"], ["library", "Library"], ["modified", "Newest"], ["size", "Largest"]]) {
    const o = el(doc, "option", { text: label });
    o.value = val;
    sortSel.appendChild(o);
  }
  const addBtn = el(doc, "button", {
    cls: "image-bank-btn image-bank-btn--primary",
    text: "Add from SharePoint",
    attrs: { type: "button" },
  });
  addBtn.style.flex = "0 0 auto";
  toolbar.append(search, sortSel, addBtn);

  const status = el(doc, "div", { cls: "image-bank-status", attrs: { role: "status", "aria-live": "polite" } });

  // The "paired with {drawing}" filter banner — shown only while a doc filter
  // is active, with a one-click way back to the full bank.
  const filterBar = el(doc, "div", { cls: "image-bank-filter" });
  filterBar.style.display = "none";
  const filterLabel = el(doc, "span", { cls: "image-bank-filter-label" });
  const filterClear = el(doc, "button", {
    cls: "image-bank-filter-clear",
    text: "Show all",
    attrs: { type: "button" },
  });
  filterBar.append(filterLabel, filterClear);

  const grid = el(doc, "div", { cls: "image-bank-grid" });
  const empty = el(doc, "div", { cls: "image-bank-empty" });

  // Lightbox: a click on any thumbnail opens the image full-size with its
  // metadata + the same three reference actions, so an operator can inspect a
  // render or detail before pulling it into the build.
  const lightbox = el(doc, "div", {
    cls: "image-bank-lightbox",
    attrs: { role: "dialog", "aria-modal": "true", "aria-label": "Image preview" },
  });
  const lbPanel = el(doc, "div", { cls: "image-bank-lightbox-panel" });
  const lbHead = el(doc, "div", { cls: "image-bank-lightbox-head" });
  const lbTitle = el(doc, "div", { cls: "image-bank-lightbox-title" });
  const lbClose = el(doc, "button", {
    cls: "image-bank-lightbox-close",
    text: "✕",
    title: "Close preview",
    attrs: { type: "button", "aria-label": "Close preview" },
  });
  lbHead.append(lbTitle, lbClose);
  const lbFig = el(doc, "figure", { cls: "image-bank-lightbox-fig" });
  const lbImg = el(doc, "img", { attrs: { alt: "" } });
  lbFig.appendChild(lbImg);
  const lbSub = el(doc, "div", { cls: "image-bank-lightbox-sub" });
  const lbActions = el(doc, "div", { cls: "image-bank-lightbox-actions" });
  const lbUse = el(doc, "button", {
    cls: "image-bank-btn image-bank-btn--primary",
    text: "Use in build",
    attrs: { type: "button" },
  });
  const lbCite = el(doc, "button", { cls: "image-bank-btn", text: "Cite", attrs: { type: "button" } });
  const lbCopy = el(doc, "button", { cls: "image-bank-btn", text: "Copy link", attrs: { type: "button" } });
  lbActions.append(lbUse, lbCite, lbCopy);
  lbPanel.append(lbHead, lbFig, lbSub, lbActions);
  lightbox.appendChild(lbPanel);

  root.append(toolbar, status, filterBar, grid, empty, lightbox);
  host.appendChild(root);

  function setStatus(text) {
    status.textContent = text || "";
  }

  function notify(kind, msg, meta) {
    try {
      opts.notify?.(kind, msg, meta);
    } catch {
      /* notification is best-effort */
    }
  }

  // Resolve a tile's thumbnail lazily + cached. Wired through an
  // IntersectionObserver when available so offscreen tiles never fetch.
  function paintThumb(imgEl, itemId) {
    if (typeof opts.resolveThumb !== "function") return;
    Promise.resolve(opts.resolveThumb(itemId))
      .then((url) => {
        if (!url || !imgEl.isConnected) return;
        const pic = doc.createElement("img");
        pic.alt = "";
        pic.loading = "lazy";
        pic.decoding = "async";
        pic.src = url;
        imgEl.innerHTML = "";
        imgEl.appendChild(pic);
      })
      .catch(() => {
        /* a missing thumbnail keeps the skeleton — never throws */
      });
  }

  function observeThumb(imgEl, itemId) {
    if (observer) {
      imgEl.dataset.itemId = itemId;
      observer.observe(imgEl);
    } else {
      paintThumb(imgEl, itemId);
    }
  }

  if (win && typeof win.IntersectionObserver === "function") {
    observer = new win.IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const node = entry.target;
          observer.unobserve(node);
          paintThumb(node, node.dataset.itemId || "");
        }
      },
      { root: grid, rootMargin: "200px" },
    );
  }

  function chipFor(image) {
    return imageReferenceChip(image);
  }

  function copyLink(image) {
    const chip = chipFor(image);
    const text = chip.token;
    const clip = win && win.navigator && win.navigator.clipboard;
    if (clip && typeof clip.writeText === "function") {
      clip.writeText(text).then(
        () => notify("info", `Copied a citation for "${image.label}".`, { source: "image_bank" }),
        () => notify("info", `Citation: ${text}`, { source: "image_bank" }),
      );
    } else {
      notify("info", `Citation: ${text}`, { source: "image_bank" });
    }
  }

  function useInBuild(image) {
    const chip = chipFor(image);
    try {
      opts.onUseInBuild?.(chip);
      // Session-local only — All-Ingest stages a client row; nothing is
      // uploaded. The toast must not say the image is on the bid.
      const label = image.label || image.name || "image";
      notify(
        "success",
        tr("Staged \"{name}\" in this session — not yet on the bid. Add Files to publish it.").replace(
          "{name}",
          label,
        ),
        {
          source: "image_bank",
          dfmaAction: { type: "open-panel", panel: "bid_upload", label: "Add files →" },
        },
      );
    } catch {
      /* host decides downstream behaviour */
    }
  }

  function cite(image) {
    const chip = chipFor(image);
    try {
      opts.onCite?.(chip);
    } catch {
      /* best-effort */
    }
  }

  function closePreview() {
    lbCurrent = null;
    lightbox.classList.remove("is-open");
    lbImg.removeAttribute("src");
  }

  function openPreview(image) {
    lbCurrent = image;
    lbTitle.textContent = image.label || image.name || "Image";
    lbTitle.title = image.name || "";
    const bits = [];
    if (image.revisionTag) bits.push(image.revisionTag);
    if (image.superseded) bits.push("superseded");
    if (image.path) bits.push(image.path);
    if (image.docId) bits.push(`pairs with ${image.docId}`);
    lbSub.textContent = bits.join("  ·  ");
    lbImg.removeAttribute("src");
    lbImg.alt = image.label || image.name || "";
    lbUse.onclick = () => useInBuild(image);
    lbCite.onclick = () => {
      cite(image);
      closePreview();
    };
    lbCopy.onclick = () => copyLink(image);
    lightbox.classList.add("is-open");
    try {
      lbClose.focus();
    } catch {
      /* focus is best-effort */
    }
    if (typeof opts.resolveThumb === "function") {
      Promise.resolve(opts.resolveThumb(image.id || image.key))
        .then((url) => {
          if (url && lbCurrent === image) lbImg.src = url;
        })
        .catch(() => {
          /* a missing preview just shows an empty frame */
        });
    }
  }

  lbClose.addEventListener("click", closePreview);
  lightbox.addEventListener("click", (ev) => {
    // Click on the backdrop (outside the panel) dismisses.
    if (ev.target === lightbox) closePreview();
  });
  const onKeydown = (ev) => {
    if (ev.key === "Escape" && lightbox.classList.contains("is-open")) closePreview();
  };
  if (win) win.addEventListener("keydown", onKeydown);

  // Index the current bank by controlling drawing — shared by the pairing
  // chips and the parts-bank bridge that asks "any imagery for A-101?".
  function imagesForDoc(docId) {
    return imagesForDocModel(indexImages(images), docId);
  }

  function syncFilterBar() {
    if (docFilter) {
      filterLabel.textContent = `Paired with ${docFilter}`;
      filterBar.style.display = "flex";
    } else {
      filterBar.style.display = "none";
    }
  }

  // The library (SharePoint drive / top folder) an image belongs to — the
  // first path segment, falling back to its library id. Used as a group header.
  function libraryLabelOf(img) {
    const seg = String(img.path || "").split("/").filter(Boolean)[0];
    return seg || img.libraryId || "Other";
  }

  // Apply the doc filter (exact drawing id), then text search, then order —
  // the order the grid is painted in. "library" groups by SharePoint library
  // (then name); every other order is a flat sort.
  function computeView() {
    const base = docFilter ? images.filter((img) => img.docId === docFilter) : images;
    const filtered = filterImages(base, query);
    if (sortBy === "library") {
      const view = [...filtered].sort(
        (a, b) =>
          libraryLabelOf(a).localeCompare(libraryLabelOf(b)) ||
          String(a.name).localeCompare(String(b.name)),
      );
      return { view, grouped: true };
    }
    return { view: sortImages(filtered, sortBy), grouped: false };
  }

  function setDocFilter(docId) {
    docFilter = String(docId || "").trim().toUpperCase();
    syncFilterBar();
    renderTiles();
  }

  filterClear.addEventListener("click", () => setDocFilter(""));

  function renderTiles() {
    if (observer) observer.disconnect();
    grid.innerHTML = "";
    syncFilterBar();
    const { view, grouped } = computeView();

    if (!images.length) {
      grid.style.display = "none";
      empty.style.display = "block";
      fillImageBankEmpty(empty, {
        doc,
        createEl: el,
        wired: typeof opts.onOpenPicker === "function",
        onAdd: openPicker,
      });
      return;
    }
    empty.style.display = "none";
    grid.style.display = "grid";

    if (!view.length) {
      grid.style.display = "none";
      empty.style.display = "block";
      empty.innerHTML = "";
      const why = docFilter
        ? `No reference images paired with ${docFilter}${query ? ` matching "${query}"` : ""}.`
        : `No images match "${query}".`;
      empty.appendChild(el(doc, "div", { text: why }));
      return;
    }

    // When grouping by library, count per group up-front so each header can
    // show its size; headers span the full grid row.
    let lastGroup = null;
    const groupCounts = new Map();
    if (grouped) {
      for (const im of view) {
        const g = libraryLabelOf(im);
        groupCounts.set(g, (groupCounts.get(g) || 0) + 1);
      }
    }

    for (const image of view) {
      if (grouped) {
        const g = libraryLabelOf(image);
        if (g !== lastGroup) {
          lastGroup = g;
          const header = el(doc, "div", { cls: "image-bank-group", text: g });
          header.appendChild(
            el(doc, "span", { cls: "image-bank-group-count", text: String(groupCounts.get(g) || 0) }),
          );
          grid.appendChild(header);
        }
      }
      const tile = el(doc, "div", { cls: `image-bank-tile${image.superseded ? " is-superseded" : ""}` });

      const thumb = el(doc, "button", {
        cls: "image-bank-thumb",
        attrs: { type: "button", "aria-label": `Preview ${image.label}` },
      });
      const skel = el(doc, "div", { cls: "image-bank-thumb-skeleton" });
      thumb.appendChild(skel);
      if (image.revisionTag) thumb.appendChild(el(doc, "span", { cls: "image-bank-rev", text: image.revisionTag }));
      // The thumbnail opens the full-size preview so an operator can actually
      // inspect the render/photo before referencing it into the build.
      thumb.addEventListener("click", () => openPreview(image));
      tile.appendChild(thumb);
      observeThumb(thumb, image.id || image.key);

      const meta = el(doc, "div", { cls: "image-bank-meta" });
      meta.appendChild(el(doc, "div", { cls: "image-bank-name", text: image.label, title: image.name }));
      meta.appendChild(
        el(doc, "div", {
          cls: "image-bank-sub",
          text: image.path || image.libraryId || "",
          title: image.path || "",
        }),
      );
      if (image.docId) {
        // Clicking the pairing chip filters the bank to that controlling
        // drawing — the Images→Parts direction of the cross-bank link.
        const docChip = el(doc, "button", {
          cls: "image-bank-doc",
          text: `pairs with ${image.docId}`,
          title: `Show only reference images for ${image.docId}`,
          attrs: { type: "button" },
        });
        docChip.addEventListener("click", (ev) => {
          ev.stopPropagation();
          setDocFilter(image.docId === docFilter ? "" : image.docId);
        });
        meta.appendChild(docChip);
        // S12 gap-2 — the OUTWARD half of the cross-bank link: jump from the
        // image to its controlling drawing in Document Control (the inward
        // Docs→Images chip has existed since the lineage work).
        if (typeof opts.onOpenDoc === "function") {
          const openDocBtn = el(doc, "button", {
            cls: "image-bank-doc image-bank-doc-open",
            text: "Docs →",
            title: `Open Drawings & specs for ${image.docId}`,
            attrs: { type: "button", "data-image-open-doc": image.docId },
          });
          openDocBtn.addEventListener("click", (ev) => {
            ev.stopPropagation();
            try {
              opts.onOpenDoc(image.docId);
            } catch {
              /* deep-link is best-effort */
            }
          });
          meta.appendChild(openDocBtn);
        }
      }
      tile.appendChild(meta);

      const actions = el(doc, "div", { cls: "image-bank-actions" });
      // R6 calm: a repeated tile action is a link, not a fill — the surface's
      // one primary stays the toolbar's "Add from SharePoint".
      const useBtn = el(doc, "button", {
        cls: "image-bank-btn",
        text: "Use in build",
        title: "Stage this image in this session (All-Ingest). Add Files to put it on the bid.",
        attrs: { type: "button" },
      });
      useBtn.addEventListener("click", () => useInBuild(image));
      const citeBtn = el(doc, "button", {
        cls: "image-bank-btn",
        text: "Cite",
        title: "Drop a citation into the LLM Feedback box / AI.",
        attrs: { type: "button" },
      });
      citeBtn.addEventListener("click", () => cite(image));
      const copyBtn = el(doc, "button", {
        cls: "image-bank-btn",
        text: "Copy link",
        title: "Copy a markdown citation to paste anywhere.",
        attrs: { type: "button" },
      });
      copyBtn.addEventListener("click", () => copyLink(image));
      actions.append(useBtn, citeBtn, copyBtn);
      tile.appendChild(actions);

      grid.appendChild(tile);
    }
  }

  function setImages(list) {
    images = dedupeImages(list);
    renderTiles();
    // Let the host (Components panel) repaint parts-bank pairing badges once
    // the bank's contents change.
    try {
      opts.onChange?.(images.length);
    } catch {
      /* host callback is best-effort */
    }
  }

  // Merge freshly pulled/discovered descriptors into the bank.
  function addImages(items) {
    const incoming = (Array.isArray(items) ? items : []).map(toBankImage);
    setImages([...images, ...incoming]);
    return images.length;
  }

  function openPicker() {
    if (typeof opts.onOpenPicker !== "function") {
      markImageBankUnwired(status, "add", notify);
      return;
    }
    opts.onOpenPicker((pulled) => {
      const before = images.length;
      addImages(pulled);
      const added = images.length - before;
      setStatus(
        added > 0
          ? `Added ${added} image${added === 1 ? "" : "s"} from SharePoint.`
          : "No new images selected.",
      );
    });
  }

  async function refresh() {
    if (typeof opts.discoverImages !== "function") {
      setImages([]);
      markImageBankUnwired(status, "browse");
      return;
    }
    setStatus("Loading reference images…");
    try {
      const items = await opts.discoverImages();
      setImages(buildImageBank(items));
      discovered = true;
      const n = images.length;
      setStatus(
        n
          ? `${n} reference image${n === 1 ? "" : "s"} in the connected workspace.`
          : "No reference images in the connected workspace yet.",
      );
    } catch {
      setImages([]);
      setStatus("Could not load reference images. Try Add from SharePoint.");
    }
  }

  // Lazy: only discover the first time the tab is shown.
  function ensureLoaded() {
    if (discovered) return;
    void refresh();
  }

  search.addEventListener("input", () => {
    query = search.value || "";
    renderTiles();
  });
  sortSel.addEventListener("change", () => {
    sortBy = sortSel.value || "name";
    renderTiles();
  });
  addBtn.addEventListener("click", openPicker);

  renderTiles();

  return {
    refresh,
    ensureLoaded,
    addImages,
    /** Reference images paired with a controlling drawing id (for the parts bank). */
    imagesForDoc,
    /** Focus the bank on one drawing's imagery (parts-bank → Images jump). */
    focusDoc: (docId) => {
      setDocFilter(docId);
      ensureLoaded();
    },
    /** Open the full-size preview by item id (used by tests / deep links). */
    preview: (itemId) => {
      const img = images.find((i) => (i.id || i.key) === itemId);
      if (img) openPreview(img);
    },
    /** Current bank size — for tests / diagnostics. */
    count: () => images.length,
    dispose: () => {
      if (observer) observer.disconnect();
      observer = null;
      if (win) win.removeEventListener("keydown", onKeydown);
      host.innerHTML = "";
    },
  };
}

export default { mountImageBank };
