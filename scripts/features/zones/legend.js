/* Zones, factions and the scale in the legend. */

import { press, toggleFaction, toggleLayer } from "../../core/view.js";
import { mark } from "../../ui/audience.js";
import { button, el } from "../../ui/dom.js";
import { addButton, legendRow } from "../../ui/legend.js";

export function zonesLegend({ t, store, shell, apply, forms, place, placing, measure, useGrid }) {
  function factionRow(view, zone, faction) {
    const count = zone.seeds.filter((s) => s.influence.faction === faction.id).length;
    const active = placing()?.layer === zone.id && placing()?.faction === faction.id;
    return el("div", { class: "cm-line cm-faction" },
      legendRow({
        name: faction.name,
        color: faction.color,
        count,
        extra: shell.canEdit() ? mark(t, faction.visible) : "",
        on: faction.on,
        solo: view.solo.factions.includes(faction.id),
        title: t("SoloHint"),
        data: { "data-faction": faction.id },
        onclick: (event) => apply(press(store.filters, store.view.solo, "factions", faction.id, event.shiftKey,
          (filters) => toggleFaction(filters, faction.id))),
      }),
      shell.state.edit
        ? [
            button("⊕", () => place(zone, faction), { class: `cm-icon cm-place${active ? " cm-on" : ""}`, title: t("PlaceSeeds"), "data-place": `${zone.id}/${faction.id}` }),
            button("✎", () => forms.faction(faction), { class: "cm-icon", title: t("EditFaction") }),
          ]
        : null);
  }

  function zoneBlock(view, zone) {
    const editing = shell.state.edit;
    const factions = view.factions.filter((f) => editing || zone.seeds.some((s) => s.influence.faction === f.id));
    const unscaled = zone.mode !== "voronoi" && !view.scale;
    return el("div", { class: "cm-layer", "data-zone": zone.id },
      el("div", { class: "cm-line" },
        legendRow({
          name: zone.name,
          color: "#ff2a6d",
          count: zone.seeds.length,
          on: zone.on,
          extra: shell.canEdit() ? mark(t, zone.visible) : "",
          data: { "data-influence": zone.id },
          solo: view.solo.zones.includes(zone.id),
          title: t("SoloHint"),
          onclick: (event) => apply(press(store.filters, store.view.solo, "zones", zone.id, event.shiftKey,
            (filters) => toggleLayer(filters, view.zones, zone.id))),
        }),
        editing ? button("✎", () => forms.zone(zone), { class: "cm-icon", title: t("EditZone") }) : null),
      zone.on
        ? [
            el("input", {
              type: "range", min: 0.1, max: 1, step: 0.05, value: zone.opacity,
              class: "cm-opacity", "aria-label": `${t("Opacity")}: ${zone.name}`,
              oninput: (e) => store.setFilters({ ...store.filters, opacity: { ...store.filters.opacity, [zone.id]: Number(e.target.value) } }),
              onchange: () => apply(store.filters),
            }),
            el("p", { class: "cm-mode" }, `${t(`Modes.${zone.mode}`)}${unscaled ? ` — ${t("NeedsScale")}` : ""}`),
            factions.map((faction) => factionRow(view, zone, faction)),
          ]
        : null);
  }

  return (view) => {
    const editing = shell.state.edit;
    if (!view.zones.length && !editing) return [];
    return {
      order: 15,
      title: t("Influence"),
      add: editing ? addButton(t("NewZone"), () => forms.zone(null), "cm-new-zone") : null,
      nodes: [
        view.zones.map((zone) => zoneBlock(view, zone)),
        editing && view.zones.length
          ? [
              el("p", { class: "cm-mode cm-scale-now" },
                view.scale
                  ? `${t("Scale")}: 1 ${view.scale.units} = ${Number(view.scale.pixelsPerUnit.toPrecision(3))} px`
                  : t("NoScale")),
              el("div", { class: "cm-actions" },
                button(t("NewFaction"), () => forms.faction(null), { class: "cm-new-faction" }),
                button(t("Calibrate"), measure, { class: "cm-calibrate" }),
                view.scale ? null : button(t("UseGrid"), useGrid)),
            ]
          : null,
      ],
    };
  };
}
