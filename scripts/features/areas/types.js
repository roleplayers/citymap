/* The limit types in the legend, and the form that makes and changes them. */

import { addItem, removeItem, updateItem } from "../../core/definition.js";
import { clearSolo, press, setAll, toggleLayer } from "../../core/view.js";
import { mark } from "../../ui/audience.js";
import { button, el } from "../../ui/dom.js";
import { form } from "../../ui/form.js";
import { members } from "../../ui/members.js";
import { addButton, legendRow } from "../../ui/legend.js";

// Offered while typing a name; any other name is as good.
const SUGGESTIONS = ["Political", "Religious", "Geographic", "Economic", "Military", "Cultural", "Districts"];

export function createTypes({ t, store, shell, commands, apply }) {
  function edit(type) {
    const count = type ? store.snapshot.areas.filter((a) => a.layer === type.id).length : 0;
    shell.select(null);
    shell.panel(form({
      t,
      extra: type && members({
        t, players: store.view.players, note: t("MembersNote"),
        items: store.view.all.areas.filter((a) => a.layer === type.id),
        change: (ids, visible) => shell.run(() => commands.setVisibility("limit", ids, visible)),
      }),
      kicker: t("LimitType"),
      title: type ? type.name : t("NewType"),
      labels: { save: t("Save"), remove: t("Delete"), close: t("Close") },
      fields: [
        { name: "name", label: t("Name"), value: type?.name ?? "", suggestions: SUGGESTIONS.map((s) => t(`Suggestion.${s}`)), required: true, maxLength: 60 },
        { name: "color", label: t("Colour"), type: "color", value: type?.color ?? "#00f0ff" },
        { name: "visible", label: t("VisibleTo"), type: "audience", value: type?.visible ?? "all", players: store.view.players },
        { name: "labels", label: t("ShowNames"), type: "checkbox", value: type?.labels ?? true },
      ],
      cancel: () => shell.panel(null),
      remove: type && !count && store.view.layers.length > 1
        ? async () => {
            shell.panel(null);
            await shell.run(() => commands.editDefinition((d) => removeItem(d, "layers", type.id)));
          }
        : null,
      save: async (values) => {
        if (!values.name) return;
        shell.panel(null);
        await shell.run(() => commands.editDefinition((d) =>
          type ? updateItem(d, "layers", type.id, values) : addItem(d, "layers", values).definition));
      },
    }));
  }

  function row(layer) {
    const toggle = legendRow({
      name: layer.name,
      color: layer.color,
      count: layer.count,
      on: layer.on,
      extra: shell.canEdit() ? mark(t, layer.visible) : "",
      data: { "data-layer": layer.id },
      solo: store.view.solo.limits.includes(layer.id),
      title: t("SoloHint"),
      onclick: (event) => apply(press(store.filters, store.view.solo, "limits", layer.id, event.shiftKey,
        (filters) => toggleLayer(filters, store.view.layers, layer.id))),
    });
    const opacity = el("input", {
      type: "range", min: 0.1, max: 1, step: 0.05, value: layer.opacity,
      class: "cm-opacity", "aria-label": `${t("Opacity")}: ${layer.name}`,
      oninput: (e) =>
        store.setFilters({ ...store.filters, opacity: { ...store.filters.opacity, [layer.id]: Number(e.target.value) } }),
      onchange: () => apply(store.filters),
    });
    return el("div", { class: "cm-layer" },
      el("div", { class: "cm-line" },
        toggle,
        shell.state.edit
          ? button("✎", () => edit(store.snapshot.definition.layers.find((l) => l.id === layer.id)), { class: "cm-icon", title: t("EditType"), "data-edit": layer.id })
          : null),
      layer.on ? opacity : null);
  }

  return (view, newLimit) => ({
    order: 10,
    title: t("Limits"),
    add: shell.state.edit ? addButton(t("NewType"), () => edit(null), "cm-new-type") : null,
    nodes: [
      ...view.layers.map(row),
      el("div", { class: "cm-actions" },
        shell.state.edit ? button(t("NewLimit"), newLimit, { class: "cm-primary cm-new-area" }) : null,
        button(t("All"), () => apply(clearSolo(setAll(store.filters, view.layers, true), "limits"))),
        button(t("None"), () => apply(clearSolo(setAll(store.filters, view.layers, false), "limits")))),
    ],
  });
}
