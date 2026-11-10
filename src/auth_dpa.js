/**
 * DPA banner after a minted Entra session. Not on the public door.
 */
export function ensureDpaConsent(dpaUrl) {
  const url = String(dpaUrl || "").trim();
  if (!url || window.localStorage.getItem("luxon_dpa_accepted")) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const banner = document.createElement("div");
    banner.id = "luxon_dpa_consent";
    banner.style.cssText =
      "position:fixed;left:12px;right:12px;bottom:12px;z-index:1000;" +
      "background:#1f232b;color:#e8eaed;border:1px solid #3a3f4b;" +
      "border-radius:6px;padding:10px 12px;display:flex;gap:10px;" +
      "align-items:center;justify-content:space-between;font:13px system-ui,sans-serif";
    const msg = document.createElement("span");
    msg.appendChild(
      document.createTextNode(
        "By using MDCC Ops · assemblies you accept the MDCC data processing terms. ",
      ),
    );
    const link = document.createElement("a");
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.style.color = "#8ab4f8";
    link.textContent = "Read terms";
    msg.appendChild(link);
    msg.appendChild(document.createTextNode("."));
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = "I agree";
    btn.style.cssText =
      "background:#2c5fb8;color:#fff;border:1px solid #3771d6;" +
      "border-radius:4px;padding:5px 10px;cursor:pointer;white-space:nowrap";
    btn.addEventListener("click", () => {
      window.localStorage.setItem("luxon_dpa_accepted", new Date().toISOString());
      banner.remove();
      resolve();
    });
    banner.appendChild(msg);
    banner.appendChild(btn);
    document.body.appendChild(banner);
  });
}
