/* The forms of a zone, a faction and the map's scale. */

import { addItem, removeItem, updateItem } from "../../core/definition.js";
import { MODES } from "../../core/geometry/influence.js";
import { calibrate } from "../../core/scale.js";
import { el } from "../../ui/dom.js";
import { form } from "../../ui/form.js";
import { members } from "../../ui/members.js";
import { valueField } from "../../ui/values.js";

export function createForms({ t, store, shell, commands, documents }) {
  const labels = () => ({ save: t("Save"), remove: t("Delete"), close: t("Close") });
  const open = (spec) => {
    shell.select(null);
    shell.panel(form({ t, labels: labels(), cancel: () => shell.panel(null), ...spec }));
  };
  const write = (edit) => {
    shell.panel(null);
    return shell.run(() => commands.editDefinition(edit));
  };
  const choice = (key, values) => [["", t("ModuleSetting")], ...values.map((v) => [v, t(`${key}.${v}`)])];

  // The attributes a zone or a faction carries, saved with its form.
  const carried = (kind, item) =>
    valueField({ t, kind, attributes: store.view.attributes, values: item?.values, scale: store.view.scale });

  // The influence pins of a zone or a faction, with who sees each.
  const pins = (matches) =>
    members({
      t, players: store.view.players, note: t("MembersNote"),
      items: store.view.all.places.filter((p) => p.influence && matches(p.influence)),
      change: (ids, visible) => shell.run(() => commands.setVisibility("place", ids, visible)),
    });

  return {
    zone(zone) {
      const units = store.view.scale?.units;
      const attributes = carried("zone", zone);
      open({
        extra: el("div", {}, attributes.node, zone && pins((seed) => seed.layer === zone.id)),
        kicker: t("Influence"),
        title: zone ? zone.name : t("NewZone"),
        fields: [
          { name: "name", label: t("Name"), value: zone?.name ?? "", required: true, maxLength: 60 },
          { name: "mode", label: t("Mode"), value: zone?.own.mode ?? "", options: choice("Modes", MODES) },
          { name: "radius", label: units ? `${t("Radius")} (${units})` : t("Radius"), type: "number", value: zone?.radius ?? 100, min: 0.01, step: "any" },
          { name: "shading", label: t("Shading"), value: zone?.own.shading ?? "", options: choice("Shadings", ["gradient", "flat"]) },
          { name: "hiddenPins", label: t("HiddenPins"), value: zone?.hiddenPins ?? "shape", options: [["shape", t("HiddenShape")], ["ignore", t("HiddenIgnore")]] },
          { name: "radiusPerPin", label: t("RadiusPerPin"), type: "checkbox", value: zone?.radiusPerPin ?? true },
          { name: "overlap", label: t("Overlap"), value: zone?.own.overlap ?? "", options: choice("Overlaps", ["contested", "owner"]) },
          { name: "visible", label: t("VisibleTo"), type: "audience", value: zone?.visible ?? "gm", players: store.view.players },
        ],
        remove: zone && !zone.seeds.length ? () => write((d) => removeItem(d, "layers", zone.id)) : null,
        save: (values) => {
          if (!values.name) return;
          const data = { ...values, values: attributes.values() };
          write((d) => zone
            ? updateItem(d, "layers", zone.id, data)
            : addItem(d, "layers", { ...data, kind: "influence" }).definition);
        },
      });
    },

    faction(faction) {
      const used = faction && store.snapshot.places.some((p) => p.influence?.faction === faction.id);
      const attributes = carried("faction", faction);
      open({
        extra: el("div", {}, attributes.node, faction && pins((seed) => seed.faction === faction.id)),
        kicker: t("Faction"),
        title: faction ? faction.name : t("NewFaction"),
        fields: [
          { name: "name", label: t("Name"), value: faction?.name ?? "", required: true, maxLength: 60 },
          { name: "color", label: t("Colour"), type: "color", value: faction?.color ?? "#ff2a6d" },
          { name: "icon", label: t("OwnPicture"), type: "image", value: faction?.icon ?? "", pick: documents.pickImage },
          { name: "visible", label: t("VisibleTo"), type: "audience", value: faction?.visible ?? "all", players: store.view.players },
        ],
        remove: faction && !used ? () => write((d) => removeItem(d, "factions", faction.id)) : null,
        save: (values) => {
          if (!values.name) return;
          const data = { ...values, values: attributes.values() };
          write((d) => faction ? updateItem(d, "factions", faction.id, data) : addItem(d, "factions", data).definition);
        },
      });
    },

    /** Ask the distance between two points clicked on the map. */
    scale(a, b) {
      open({
        kicker: t("Scale"),
        title: t("Calibrate"),
        fields: [
          { name: "distance", label: t("Distance"), type: "number", value: 100, min: 0.001, step: "any", required: true },
          { name: "units", label: t("Units"), value: store.view.scale?.units ?? "m", maxLength: 12, suggestions: ["m", "km", "ft", "mi"] },
        ],
        save: ({ distance, units }) => {
          const scale = calibrate(a, b, distance, units);
          if (!scale) return shell.toast(t("BadScale"));
          write((d) => ({ ...d, scale }));
        },
      });
    },
  };
}
