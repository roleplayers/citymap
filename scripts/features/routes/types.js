/* The route types in the legend, and the form that makes and changes them. */

import { addItem, removeItem, updateItem } from "../../core/definition.js";
import { clearSolo, press, setAll, toggleLayer } from "../../core/view.js";
import { mark } from "../../ui/audience.js";
import { barrierField } from "../../ui/barrier.js";
import { button, el } from "../../ui/dom.js";
import { form } from "../../ui/form.js";
import { members } from "../../ui/members.js";
import { addButton, legendRow } from "../../ui/legend.js";
import { valueField } from "../../ui/values.js";

// Offered while typing a name; any other name is as good.
const SUGGESTIONS = ["Road", "Rail", "River", "Trade", "Patrol", "Smuggling", "Sea", "Air"];

export function createTypes({ t, store, shell, commands, apply }) {
  const add = (definition, data) => addItem(definition, "layers", { ...data, kind: "lines" }).definition;

  function edit(type) {
    const used = type && store.snapshot.routes.some((r) => r.layer === type.id);
    const attributes = valueField({ t, kind: "routeType", attributes: store.view.attributes, values: type?.values, scale: store.view.scale });
    const barrier = barrierField({ t, value: type?.barrier, zones: store.view.zones });
    shell.select(null);
    shell.panel(form({
      t,
      extra: el("div", {}, barrier, attributes.node, type && members({
        t, players: store.view.players, note: t("MembersNote"),
        items: store.view.all.routes.filter((r) => r.layer === type.id),
        change: (ids, visible) => shell.run(() => commands.setVisibility("route", ids, visible)),
      })),
      kicker: t("RouteType"),
      title: type ? type.name : t("NewRouteType"),
      labels: { save: t("Save"), remove: t("Delete"), close: t("Close") },
      fields: [
        { name: "name", label: t("Name"), value: type?.name ?? "", suggestions: SUGGESTIONS.map((s) => t(`RouteSuggestion.${s}`)), required: true, maxLength: 60 },
        { name: "color", label: t("Colour"), type: "color", value: type?.color ?? "#ff8a1f" },
        { name: "dashed", label: t("DashedLine"), type: "checkbox", value: type?.dashed ?? false },
        { name: "visible", label: t("VisibleTo"), type: "audience", value: type?.visible ?? "all", players: store.view.players },
      ],
      cancel: () => shell.panel(null),
      remove: type && !used
        ? async () => {
            shell.panel(null);
            await shell.run(() => commands.editDefinition((d) => removeItem(d, "layers", type.id)));
          }
        : null,
      save: async (values) => {
        if (!values.name) return;
        const data = { ...values, values: attributes.values(), barrier: barrier.read() };
        shell.panel(null);
        await shell.run(() => commands.editDefinition((d) =>
          type ? updateItem(d, "layers", type.id, data) : add(d, data)));
      },
    }));
  }

  function row(type) {
    const toggle = legendRow({
      name: type.name,
      color: type.color,
      count: type.count,
      on: type.on,
      extra: shell.canEdit() ? mark(t, type.visible) : "",
      data: { "data-route-type": type.id },
      solo: store.view.solo.routes.includes(type.id),
      title: t("SoloHint"),
      onclick: (event) => apply(press(store.filters, store.view.solo, "routes", type.id, event.shiftKey,
        (filters) => toggleLayer(filters, store.view.routeTypes, type.id))),
    });
    const opacity = el("input", {
      type: "range", min: 0.1, max: 1, step: 0.05, value: type.opacity,
      class: "cm-opacity", "aria-label": `${t("Opacity")}: ${type.name}`,
      oninput: (e) =>
        store.setFilters({ ...store.filters, opacity: { ...store.filters.opacity, [type.id]: Number(e.target.value) } }),
      onchange: () => apply(store.filters),
    });
    return el("div", { class: "cm-layer" },
      el("div", { class: "cm-line" },
        toggle,
        shell.state.edit
          ? button("✎", () => edit(store.snapshot.definition.layers.find((l) => l.id === type.id)), { class: "cm-icon", title: t("EditRouteType"), "data-edit": type.id })
          : null),
      type.on ? opacity : null);
  }

  return {
    add,
    legend(view, newRoute) {
      const editing = shell.state.edit;
      if (!view.routeTypes.length && !editing) return [];
      return {
        order: 12,
        title: t("Routes"),
        add: editing ? addButton(t("NewRouteType"), () => edit(null), "cm-new-route-type") : null,
        nodes: [
          ...view.routeTypes.map(row),
          el("div", { class: "cm-actions" },
            editing ? button(t("NewRoute"), newRoute, { class: "cm-primary cm-new-route" }) : null,
            view.routeTypes.length > 1
              ? [
                  button(t("All"), () => apply(clearSolo(setAll(store.filters, view.routeTypes, true), "routes"))),
                  button(t("None"), () => apply(clearSolo(setAll(store.filters, view.routeTypes, false), "routes"))),
                ]
              : null),
        ],
      };
    },
  };
}
