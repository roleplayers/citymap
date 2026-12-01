/* The attribute values of one thing, each with where it comes from. */

import { valueAt } from "../core/attributes.js";
import { heatColor, position } from "../core/heat.js";
import { el } from "./dom.js";

const signed = (n) => (n > 0 ? `+${n}` : `−${Math.abs(n)}`);
const said = ({ name, set, adjust }) =>
  [name, set === null ? null : `= ${set}`, adjust ? signed(adjust) : null].filter(Boolean).join(" ");

export function meters(view, target) {
  return view.attributes.flatMap((attribute) => {
    const found = valueAt(view, attribute, target);
    if (!found) return [];
    const color = heatColor(attribute, found.value);
    return el("div", { class: "cm-meter", "data-meter": attribute.id },
      el("span", {}, attribute.name),
      el("b", { style: `color:${color}` }, String(found.value)),
      el("i", {}, el("s", { style: `width:${position(attribute, found.value) * 100}%;background:${color}` })),
      el("small", {}, found.sources.map(said).join(" · ")));
  });
}
