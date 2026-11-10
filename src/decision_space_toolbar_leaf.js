import { tr } from "./i18n.js";

const KIND_GLOSSES = Object.freeze({
  procurement_requirement: "BOQ & Spec Items",
  manufacturing_strategy: "Make or Buy",
  assembly_candidate: "Assembly Groups",
  optimization_proposal: "Reuse Proposals",
});

export function mountDecisionToolbar({
  doc,
  kinds,
  canOperate,
  onFilter,
  onSeed,
  onOptimize,
} = {}) {
  const ownerDoc = doc || document;
  const options = Array.isArray(kinds) ? kinds : [];
  const el = ownerDoc.createElement("div");
  el.className = "ds-toolbar";

  const optionLabel = (kind) => `${kind} → ${tr(KIND_GLOSSES[kind] || kind)}`;
  const addOption = (select, value, label) => {
    const option = ownerDoc.createElement("option");
    option.value = value;
    option.textContent = label;
    select.appendChild(option);
  };

  const filter = ownerDoc.createElement("select");
  filter.className = "po-input po-input-sm";
  filter.title = tr("Filter by kind");
  addOption(filter, "", tr("all kinds"));
  for (const kind of options) addOption(filter, kind, optionLabel(kind));
  filter.addEventListener("change", () => onFilter?.(filter.value));
  el.appendChild(filter);

  if (canOperate) {
    const seed = ownerDoc.createElement("select");
    seed.className = "po-input po-input-sm";
    seed.title = tr("Kind to interpret");
    for (const kind of options.filter((item) => item !== "optimization_proposal")) {
      addOption(seed, kind, optionLabel(kind));
    }

    const interpret = ownerDoc.createElement("button");
    interpret.className = "step-dec-btn";
    interpret.type = "button";
    interpret.setAttribute("data-ds-interpret", "1");
    interpret.addEventListener("click", () => onSeed?.(seed.value));

    const optimize = ownerDoc.createElement("button");
    optimize.className = "step-dec-btn";
    optimize.type = "button";
    optimize.addEventListener("click", () => onOptimize?.());

    const advanced = ownerDoc.createElement("details");
    advanced.className = "ds-advanced-line";
    advanced.setAttribute("data-ds-advanced", "");
    const summary = ownerDoc.createElement("summary");
    summary.textContent = tr("Re-seed or Optimize Proposals (Advanced)");
    advanced.appendChild(summary);

    const setHasEntries = (hasEntries) => {
      if (hasEntries) {
        interpret.textContent = tr("Re-run Interpret from files");
        optimize.textContent = tr("Optimize assembly reuse");
        advanced.append(seed, interpret, optimize);
        el.appendChild(advanced);
        return;
      }
      interpret.textContent = tr("Interpret");
      optimize.textContent = tr("Optimize");
      el.append(seed, interpret, optimize);
      advanced.remove();
    };

    setHasEntries(false);
    return { el, setHasEntries };
  }

  return { el, setHasEntries() {} };
}

export default { mountDecisionToolbar };
