/** Local filtering of the bid picker and its version rows; typing never starts a server job. */
const FIELDS = ["bidSlug", "runId", "keyPrefix", "label", "extractionLine"];

export function matchesVersionsSearch(row, query) {
  const text = String(query || "").trim().toLowerCase();
  return !text || FIELDS.some((field) => String(row?.[field] || "").toLowerCase().includes(text));
}

export function versionBidValues(select) {
  return [...(select?.options || [])].map((option) => option.value).filter(Boolean);
}

/** Keep the selected bid intact while narrowing the available choices and visible rows. */
export function mountVersionsSearchFilter({ hostEl, onFilterChange, tr }) {
  const doc = hostEl.ownerDocument;
  const field = doc.createElement("label");
  field.className = "versions-field";
  const label = doc.createElement("span");
  label.textContent = tr("Search bids");
  const input = doc.createElement("input");
  input.type = "search";
  input.dataset.versionsSearch = "";
  input.placeholder = tr("Search bids by name or run ID…");
  input.autocomplete = "off";
  field.append(label, input);
  const list = hostEl.querySelector(".versions-list-wrap");
  if (list) list.before(field);
  else hostEl.appendChild(field);
  const onInput = () => onFilterChange(input.value);
  input.addEventListener("input", onInput);
  return {
    query: () => input.value,
    dispose() { input.removeEventListener("input", onInput); field.remove(); },
  };
}

/** Picker construction lives beside its filtering so the panel stays within its source budget. */
export function fillVersionBidOptions(select, bids, preselectBid, tr) {
  select.replaceChildren();
  for (const bid of bids) {
    const opt = select.ownerDocument.createElement("option");
    opt.value = bid.bidSlug;
    const count = versionsWord(bid.versionCount, tr);
    opt.textContent = bid.bidSlug === "_legacy"
      ? `${bid.bidSlug} (${tr("older bids")}, ${count})` : `${bid.bidSlug} (${count})`;
    opt.dataset.versionsSearchText = JSON.stringify(bid);
    select.appendChild(opt);
  }
  if (preselectBid && bids.some((bid) => bid.bidSlug === preselectBid)) select.value = preselectBid;
}

const versionsWord = (n, tr) => (n === 1 ? tr("{n} version") : tr("{n} versions")).replace("{n}", String(n));

/**
 * One count rule for every option: the number is every listed row (GET /bids
 * versionCount — openable versions plus saved files). Phase 7: once a bid's rows
 * are read, its option keeps that same total and adds the banner's split
 * ("st1 (4 versions: 3 ready, 1 saved file)"), so a selected bid never reads
 * lower than the unselected ones (Phase 6 showed 3 beside the list's 4).
 */
export function syncBidOptionCount(select, bid, signal, tr) {
  const opt = [...(select?.options || [])].find((o) => o.value === bid);
  if (!opt || !signal) return;
  const n = Number(signal.openableCount) || 0;
  const r = Number(signal.receiptCount) || 0;
  const count = versionsWord(n + r, tr) + (r
    ? `: ${tr("{n} ready").replace("{n}", String(n))}, ${(r === 1 ? tr("{n} saved file") : tr("{n} saved files")).replace("{n}", String(r))}`
    : "");
  opt.textContent = bid === "_legacy" ? `${bid} (${tr("older bids")}, ${count})` : `${bid} (${count})`;
}

export function applyVersionsSearch({ query, bidSel, tableBody, rows }) {
  for (const option of bidSel.options) {
    const bid = JSON.parse(option.dataset.versionsSearchText || "{}");
    const currentRowsMatch = option.value === bidSel.value && rows.some((row) => matchesVersionsSearch(row, query));
    option.hidden = !matchesVersionsSearch(bid, query) && !currentRowsMatch;
    option.disabled = option.hidden;
  }
  [...tableBody.rows].forEach((row, index) => {
    row.hidden = !matchesVersionsSearch({ bidSlug: bidSel.value, ...rows[index] }, query);
  });
}
