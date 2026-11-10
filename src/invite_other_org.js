/**
 * Invite another org — market sentence + Chat/Help how-to.
 *
 * Depth: app/docs/INVITE_OTHER_ORG.md
 * Not a self-serve internet door. Not a sixth SOS rung. Not a new dashboard.
 */

/** Market + Chat seal — they plug in work email after MDCC invites once. */
export const INVITE_OTHER_ORG_FACE =
  "They sign in with their work Microsoft email as a guest in our tenant and bind a SharePoint library they can already open. You invite them once.";

export const INVITE_OTHER_ORG_NOT =
  "Not any address that looks corporate. Not a self-serve internet door. Not a silent tenant walker. JB-6 same-project overlay is Help — Entra guest create stays the playbook / IT.";

export const INVITE_OTHER_ORG_MDCC = Object.freeze([
  "Entra: Users → Invite external user — their work email. They accept the guest mail.",
  "Domain allowlist: add their host to OPENCLAW_ENTRA_REQUIRED_DOMAIN and VITE_ENTRA_REQUIRED_DOMAIN (comma-separated; viewer is a rebuild).",
  "ACL: add that work email (and the #EXT# UPN if that is what /v1/me shows) on the project — rank + class.",
  "SharePoint: add them as members of this project's library (Feed · RCD · Return). SITE_IDS if it is a new site.",
]);

export const INVITE_OTHER_ORG_THEM = Object.freeze([
  "Open www.mdcc.online → Sign in with Microsoft — that same work email.",
  "Add Files → From SharePoint → Bind the project library → Pull.",
  "Vendors who only send a catalog stay on the vendor drop — not this invite.",
]);

function _steps(title, rows) {
  return `${title}\n${rows.map((line, i) => `${i + 1}. ${line}`).join("\n")}`;
}

export const INVITE_ORG_HELP = Object.freeze({
  id: "invite_other_org",
  title: "Invite another org — work email + their SharePoint",
  keywords: Object.freeze([
    "invite org",
    "invite other org",
    "invite another org",
    "invite another firm",
    "invite a firm",
    "onboard studio",
    "onboard fabricator",
    "invite partner",
    "other organization",
    "other organisation",
    "iba pang org",
    "invite guest",
    "invite a guest",
    "invite the guest",
    "invite external",
    "invite external user",
    "how to invite",
    "plug in email",
    "corporate email",
    "work microsoft email",
  ]),
  answer:
    INVITE_OTHER_ORG_FACE +
    "\n\n" +
    _steps("MDCC (you)", INVITE_OTHER_ORG_MDCC) +
    "\n\n" +
    _steps("Them", INVITE_OTHER_ORG_THEM) +
    "\n\n" +
    INVITE_OTHER_ORG_NOT +
    "\n\nWhere: Chat → invite org. Depth: Help / INVITE_OTHER_ORG.md. Spaces stays SoR.",
});
