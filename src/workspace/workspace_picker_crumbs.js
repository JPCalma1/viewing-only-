/** Breadcrumb buttons for the workspace picker stack. */

export function renderWorkspaceCrumbs(crumbsEl, stack, doc, popTo) {
  if (!crumbsEl) return;
  crumbsEl.textContent = "";
  stack.forEach((node, i) => {
    const isLast = i === stack.length - 1;
    const button = doc.createElement("button");
    button.type = "button";
    button.className = "luxon-wsp-crumb";
    button.textContent = node.name;
    if (isLast) button.setAttribute("aria-current", "true");
    else button.addEventListener("click", () => void popTo(i));
    crumbsEl.appendChild(button);
    if (!isLast) {
      const sep = doc.createElement("span");
      sep.textContent = "›";
      sep.setAttribute("aria-hidden", "true");
      sep.title = "separator";
      crumbsEl.appendChild(sep);
    }
  });
}
