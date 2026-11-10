/* Classic script: recovery must work even when the application's module graph fails. */
(function () {
  setTimeout(function () {
    var overlay = document.getElementById("luxon-boot-loading");
    if (!overlay || overlay.classList.contains("luxon-boot-loading--hide")) return;
    var card = overlay.querySelector(".luxon-boot-loading__card");
    if (!card) return;
    overlay.setAttribute("aria-label", "Workspace startup incomplete");
    card.textContent = "";
    var title = document.createElement("p");
    title.textContent = "The workspace has not finished loading";
    var detail = document.createElement("p");
    detail.textContent = "Check your connection, then reload. If this continues, contact MDCC through the company website.";
    var reload = document.createElement("button");
    reload.type = "button";
    reload.textContent = "Reload page";
    reload.style.cssText = "min-height:44px;padding:10px 16px;margin:8px;cursor:pointer";
    reload.addEventListener("click", function () { window.location.reload(); });
    var contact = document.createElement("a");
    contact.href = "https://mdcc.com.ph/";
    contact.textContent = "MDCC company website";
    contact.style.cssText = "display:block;color:inherit;padding:12px;text-decoration:underline";
    card.style.cssText = "max-width:30rem;padding:24px;line-height:1.5";
    card.appendChild(title);
    card.appendChild(detail);
    card.appendChild(reload);
    card.appendChild(contact);
  }, 30000);
})();
