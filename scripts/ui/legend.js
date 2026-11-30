/* The legend: the layers the user may see, each a switch and an opacity. */

import { setAll, toggleLayer } from "../core/view.js";
import { button, el } from "./dom.js";

export function createLegend({ t, store, saveFilters, extra }) {
  const rows = el("div", { class: "cm-rows" });
  const root = el("aside", { class: "cm-panel cm-legend", "aria-label": t("Legend") });
  const fold = button("", () => {
    const folded = root.classList.toggle("cm-folded");
    fold.textContent = folded ? "▸" : "◂ L";
  }, { class: "cm-fold", title: t("Legend") });
  fold.textContent = "◂ L";

  const apply = (filters) => {
    store.setFilters(filters);
    saveFilters(filters);
  };
  const bulk = (on) => apply(setAll(store.filters, store.view.layers, on));

  root.append(
    fold,
    el("h3", {}, t("Layers")),
    rows,
    el("div", { class: "cm-actions" },
      button(t("All"), () => bulk(true)),
      button(t("None"), () => bulk(false))),
  );

  function row(layer) {
    const toggle = el("button", {
      type: "button",
      class: `cm-row${layer.on ? "" : " cm-off"}`,
      "aria-pressed": String(layer.on),
      "data-layer": layer.id,
      onclick: (event) => apply(toggleLayer(store.filters, store.view.layers, layer.id, { only: event.altKey })),
    },
      el("i", { style: `--c:${layer.color}` }),
      el("span", {}, layer.name, layer.visible === "gm" ? el("small", {}, ` ${t("GmOnly")}`) : null),
      el("em", {}, String(layer.count)),
      el("s", {}));
    const opacity = el("input", {
      type: "range", min: 0.1, max: 1, step: 0.05, value: layer.opacity,
      class: "cm-opacity", "aria-label": `${t("Opacity")}: ${layer.name}`,
      oninput: (event) =>
        store.setFilters({ ...store.filters, opacity: { ...store.filters.opacity, [layer.id]: Number(event.target.value) } }),
      onchange: () => saveFilters(store.filters),
    });
    return el("div", { class: "cm-layer" }, toggle, layer.on ? opacity : null);
  }

  return {
    root,
    toggleFold: () => fold.click(),
    render(view) {
      // Rebuilding would drop the slider being dragged.
      if (document.activeElement?.classList.contains("cm-opacity") && rows.contains(document.activeElement)) return;
      rows.replaceChildren(...(view?.layers.map(row) ?? []), ...extra());
    },
  };
}
