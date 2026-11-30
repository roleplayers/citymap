/*
 * Heatmaps in the legend: which one colours the limits, its scale, and the form
 * that makes and changes them. The values are set on each limit's page.
 */

import { addItem, removeItem, updateItem } from "../../core/definition.js";
import { button, el } from "../../ui/dom.js";
import { form } from "../../ui/form.js";
import { legendRow } from "../../ui/legend.js";

export function heatmapsFeature({ t, store, shell, commands, apply }) {
  function edit(heatmap) {
    shell.select(null);
    shell.panel(form({
      kicker: t("Heatmap"),
      title: heatmap ? heatmap.name : t("NewHeatmap"),
      labels: { save: t("Save"), remove: t("Delete"), close: t("Close") },
      fields: [
        { name: "name", label: t("Name"), value: heatmap?.name ?? "", required: true, maxLength: 60 },
        { name: "min", label: t("Lowest"), type: "number", value: heatmap?.min ?? 0, step: "any" },
        { name: "max", label: t("Highest"), type: "number", value: heatmap?.max ?? 10, step: "any" },
        { name: "from", label: t("LowColour"), type: "color", value: heatmap?.from ?? "#2aa7d8" },
        { name: "to", label: t("HighColour"), type: "color", value: heatmap?.to ?? "#ff2a6d" },
        { name: "visible", label: t("VisibleTo"), value: heatmap?.visible ?? "gm", options: [["gm", t("GmOnlyChoice")], ["all", t("Everyone")]] },
      ],
      cancel: () => shell.panel(null),
      remove: heatmap && (async () => {
        shell.panel(null);
        await shell.run(() => commands.editDefinition((d) => removeItem(d, "heatmaps", heatmap.id)));
      }),
      save: async (values) => {
        if (!values.name) return;
        shell.panel(null);
        await shell.run(() => commands.editDefinition((d) =>
          heatmap ? updateItem(d, "heatmaps", heatmap.id, values) : addItem(d, "heatmaps", values).definition));
      },
    }));
  }

  function row(view, heatmap) {
    const active = view.heat?.id === heatmap.id;
    const toggle = legendRow({
      name: heatmap.name,
      color: heatmap.to,
      on: active,
      extra: heatmap.visible === "gm" ? t("GmOnly") : "",
      data: { "data-heat": heatmap.id },
      onclick: () => apply({ ...store.filters, heat: active ? null : heatmap.id }),
    });
    const scale = el("div", { class: "cm-scale" },
      el("i", { style: `background:linear-gradient(90deg,${heatmap.from},${heatmap.to})` }),
      el("span", {}, String(heatmap.min)),
      el("span", {}, String(heatmap.max)));
    return el("div", { class: "cm-layer" },
      el("div", { class: "cm-line" },
        toggle,
        shell.state.edit ? button("✎", () => edit(heatmap), { class: "cm-icon", title: t("EditHeatmap") }) : null),
      active ? scale : null);
  }

  return {
    legend(view) {
      if (!view.heatmaps.length && !shell.state.edit) return [];
      return {
        order: 20,
        title: t("Heatmaps"),
        nodes: [
          ...view.heatmaps.map((heatmap) => row(view, heatmap)),
          shell.state.edit
            ? el("div", { class: "cm-actions" }, button(t("NewHeatmap"), () => edit(null), { class: "cm-new-heatmap" }))
            : null,
        ],
      };
    },
  };
}
