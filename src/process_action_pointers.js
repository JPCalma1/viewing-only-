export const WATCH_PROCESS_LABEL = "Watch the check in Versions →";

export const PROCESS_UNKNOWN_POINTER = Object.freeze({
  panelId: "versions",
  message: "The check status could not be read. Next: Refresh Versions to read it again.",
  button: "Refresh Versions →",
  action: "Refresh",
});

export const PROCESS_INPUTS_POINTER = Object.freeze({
  panelId: "versions",
  message: "The bid needs a check or an open version. Request reprocess / Open in Versions.",
  button: "Request reprocess in Versions →",
  action: "",
});
