// A refresh can rebuild a proposal section immediately after the server accepts.
// Keep its confirmed receipt on that host and bid, without making it authority.
const receipts = new WeakMap();

export function restoreProposalReceipt(host, prefix, status) {
  const held = receipts.get(host);
  if (held?.prefix === prefix && held.text) {
    status.textContent = held.text;
    status.dataset.kind = "ok";
  } else receipts.set(host, { prefix, text: "" });
}

export function confirmProposalReceipt(host, prefix, status, text) {
  // A late response from the bid left behind must not label the new bid.
  if (receipts.get(host)?.prefix !== prefix) return;
  receipts.set(host, { prefix, text });
  status.textContent = text;
  status.dataset.kind = "ok";
}
