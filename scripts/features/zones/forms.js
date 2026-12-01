/* The forms of a zone, a faction and the map's scale. */

import { addItem, removeItem, updateItem } from "../../core/definition.js";
import { MODES } from "../../core/geometry/influence.js";
import { calibrate } from "../../core/scale.js";
import { form } from "../../ui/form.js";

export function createForms({ t, store, shell, commands }) {
  const labels = () => ({ save: t("Save"), remove: t("Delete"), close: t("Close") });
  const open = (spec) => {
    shell.select(null);
    shell.panel(form({ labels: labels(), cancel: () => shell.panel(null), ...spec }));
  };
  const write = (edit) => {
    shell.panel(null);
    return shell.run(() => commands.editDefinition(edit));
  };
  const choice = (key, values) => [["", t("ModuleSetting")], ...values.map((v) => [v, t(`${key}.${v}`)])];

  return {
    zone(zone) {
      const units = store.view.scale?.units;
      open({
        kicker: t("Influence"),
        title: zone ? zone.name : t("NewZone"),
        fields: [
          { name: "name", label: t("Name"), value: zone?.name ?? "", required: true, maxLength: 60 },
          { name: "mode", label: t("Mode"), value: zone?.own.mode ?? "", options: choice("Modes", MODES) },
          { name: "radius", label: units ? `${t("Radius")} (${units})` : t("Radius"), type: "number", value: zone?.radius ?? 100, min: 0.01, step: "any" },
          { name: "radiusPerPin", label: t("RadiusPerPin"), type: "checkbox", value: zone?.radiusPerPin ?? true },
          { name: "overlap", label: t("Overlap"), value: zone?.own.overlap ?? "", options: choice("Overlaps", ["contested", "owner"]) },
          { name: "visible", label: t("VisibleTo"), value: zone?.visible ?? "gm", options: [["gm", t("GmOnlyChoice")], ["all", t("Everyone")]] },
        ],
        remove: zone && !zone.seeds.length ? () => write((d) => removeItem(d, "layers", zone.id)) : null,
        save: (values) => {
          if (!values.name) return;
          write((d) => zone
            ? updateItem(d, "layers", zone.id, values)
            : addItem(d, "layers", { ...values, kind: "influence" }).definition);
        },
      });
    },

    faction(faction) {
      const used = faction && store.snapshot.places.some((p) => p.influence?.faction === faction.id);
      open({
        kicker: t("Faction"),
        title: faction ? faction.name : t("NewFaction"),
        fields: [
          { name: "name", label: t("Name"), value: faction?.name ?? "", required: true, maxLength: 60 },
          { name: "color", label: t("Colour"), type: "color", value: faction?.color ?? "#ff2a6d" },
        ],
        remove: faction && !used ? () => write((d) => removeItem(d, "factions", faction.id)) : null,
        save: (values) => {
          if (!values.name) return;
          write((d) => faction ? updateItem(d, "factions", faction.id, values) : addItem(d, "factions", values).definition);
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
