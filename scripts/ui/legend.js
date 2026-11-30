/* The legend: a frame for the sections the features give it. */

import { button, el } from "./dom.js";

/** A switch row: colour, name, count. */
export const legendRow = ({ name, color, count, on, onclick, extra, data = {} }) =>
  el("button", {
    type: "button",
    class: `cm-row${on ? "" : " cm-off"}`,
    "aria-pressed": String(on),
    onclick,
    ...data,
  },
    el("i", { style: `--c:${color}` }),
    el("span", {}, name, extra ? el("small", {}, ` ${extra}`) : null),
    el("em", {}, count === undefined ? "" : String(count)),
    el("s", {}));

export function createLegend({ t, sections }) {
  const body = el("div", { class: "cm-rows" });
  const root = el("aside", { class: "cm-panel cm-legend", "aria-label": t("Legend") });
  const fold = button("◂ L", () => {
    const folded = root.classList.toggle("cm-folded");
    fold.textContent = folded ? "▸" : "◂ L";
  }, { class: "cm-fold", title: t("Legend") });
  root.append(fold, body);

  return {
    root,
    toggleFold: () => fold.click(),
    render() {
      // Rebuilding would drop the slider being dragged.
      if (document.activeElement?.type === "range" && body.contains(document.activeElement)) return;
      const scroll = body.scrollTop;
      body.replaceChildren(
        ...sections()
          .sort((a, b) => a.order - b.order)
          .map(({ title, nodes }) => el("section", {}, el("h3", {}, title), nodes)),
      );
      body.scrollTop = scroll;
    },
  };
}
