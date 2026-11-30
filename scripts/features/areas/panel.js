/* The side panel of an area: what it is, and for the editor, its settings. */

import { button, el } from "../../ui/dom.js";

export function areaPanel(area, { t, layers, editing, actions }) {
  const layer = layers.find((l) => l.id === area.layer);
  const head = el("header", {},
    el("span", { class: "cm-kicker" }, layer?.name ?? area.layer),
    el("h2", {}, area.name),
    el("div", { class: "cm-hazard" }));
  const close = button("✕", actions.close, { class: "cm-close", title: t("Close") });
  if (!editing) {
    return el("div", { "data-area": area.id }, close, head,
      area.visible === "gm" ? el("p", { class: "cm-note" }, t("HiddenFromPlayers")) : null,
      el("div", { class: "cm-actions" }, button(t("Frame"), actions.frame, { class: "cm-primary" })));
  }

  const field = (label, input) => el("label", { class: "cm-field" }, el("span", {}, label), input);
  const select = (name, value, options, change) =>
    el("select", { name, onchange: (e) => change(e.target.value) },
      options.map(([id, text]) => el("option", { value: id, selected: id === value }, text)));
  const convertible = area.shapes.some((s) => ["rectangle", "ellipse", "circle"].includes(s.type));

  return el("div", { "data-area": area.id }, close, head,
    field(t("Name"), el("input", {
      name: "name", value: area.name, maxLength: 80,
      onchange: (e) => e.target.value.trim() && actions.update({ name: e.target.value.trim() }),
    })),
    field(t("Layer"), select("layer", area.layer, layers.map((l) => [l.id, l.name]), (v) => actions.update({ layer: v }))),
    field(t("Colour"), el("input", {
      type: "color", name: "color", value: area.color.slice(0, 7),
      onchange: (e) => actions.update({ color: e.target.value }),
    })),
    field(t("VisibleTo"), select("visible", area.visible, [["all", t("Everyone")], ["gm", t("GmOnlyChoice")]], (v) => actions.update({ visible: v }))),
    el("p", { class: "cm-note" }, convertible ? t("ConvertHint") : t("EditHint")),
    el("div", { class: "cm-actions" },
      convertible ? button(t("Convert"), actions.convert, { class: "cm-primary" }) : null,
      button(t("AddPart"), () => actions.sketch(false)),
      button(t("CutHole"), () => actions.sketch(true), { class: "cm-data" }),
      button(t("Frame"), actions.frame),
      button(t("Delete"), actions.remove, { class: "cm-harm" })));
}
