/**
 * Withdraw dialogs (Return result, Approve, revoke) paint on the document.
 * The Issue column is overflow:auto and about 420px wide. A fixed dialog
 * kept inside that column stays beside or under the canvas Proposal glance.
 */
export function hostWithdrawModal(modalRoot, doc = typeof document !== "undefined" ? document : null) {
  const body = doc?.body;
  if (!modalRoot || !body) return false;
  if (modalRoot.parentElement !== body) body.appendChild(modalRoot);
  return true;
}
