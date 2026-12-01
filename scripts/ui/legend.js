/* The legend: a frame for the sections the features give it. */

import { button, el } from "./dom.js";

/** The plus beside a section's title, to make a new thing of that section. */
export const addButton = (title, onclick, cls) =>
  button("+", onclick, { class: `cm-add ${cls}`, title, "aria-label": title });

/** A switch row: colour, name, count; a soloed one has a switch of its own. */
export const legendRow = ({ name, color, count, on, onclick, extra, solo = false, title = null, data = {} }) =>
  el("button", {
    type: "button",
    class: `cm-row${on ? "" : " cm-off"}${solo ? " cm-solo" : ""}`,
    "aria-pressed": String(on),
    title,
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
          .map(({ title, add, nodes }) => el("section", {}, el("div", { class: "cm-head" }, el("h3", {}, title), add), nodes)),
      );
      body.scrollTop = scroll;
    },
  };
}
