/*
 * Attributes in the legend: which one is drawn as a heatmap over the limits, its
 * scale, and the form that makes and changes them. What carries a value says so
 * on its own page or form.
 */

import { COMBINES, REACHES } from "../../core/attributes.js";
import { addItem, removeItem, updateItem } from "../../core/definition.js";
import { makeGrid } from "../../core/geometry/grid.js";
import { heatImage } from "../../core/heat.js";
import { mark } from "../../ui/audience.js";
import { button, el } from "../../ui/dom.js";
import { form } from "../../ui/form.js";
import { addButton, legendRow } from "../../ui/legend.js";

const SHADE_CELLS = 9000; // how finely a shaded heatmap is computed

export function attributesFeature({ t, store, shell, camera, surface, commands, apply }) {
  let made = null; // { key, snapshot, image } the shading last computed
  function edit(attribute) {
    const units = store.view.scale?.units;
    const choices = (key, values) => values.map((v) => [v, t(`${key}.${v}`)]);
    shell.select(null);
    shell.panel(form({
      t,
      kicker: t("Attribute"),
      title: attribute ? attribute.name : t("NewAttribute"),
      labels: { save: t("Save"), remove: t("Delete"), close: t("Close") },
      fields: [
        { name: "name", label: t("Name"), value: attribute?.name ?? "", required: true, maxLength: 60 },
        { name: "min", label: t("Lowest"), type: "number", value: attribute?.min ?? 0, step: "any" },
        { name: "max", label: t("Highest"), type: "number", value: attribute?.max ?? 10, step: "any" },
        // Text, so that leaving it empty is not read as zero.
        { name: "base", label: t("StartValue"), value: attribute?.base ?? "", inputMode: "decimal", placeholder: t("Lowest") },
        { name: "from", label: t("LowColour"), type: "color", value: attribute?.from ?? "#2aa7d8" },
        { name: "to", label: t("HighColour"), type: "color", value: attribute?.to ?? "#ff2a6d" },
        { name: "reach", label: t("DefaultReach"), value: attribute?.reach ?? "page", options: choices("Reach", REACHES) },
        { name: "radius", label: units ? `${t("Radius")} (${units})` : t("Radius"), type: "number", value: attribute?.radius ?? 100, min: 0.001, step: "any" },
        { name: "combine", label: t("Combining"), value: attribute?.combine ?? "average", options: choices("Combine", COMBINES) },
        { name: "fade", label: t("Fades"), type: "checkbox", value: attribute?.fade ?? false },
        { name: "visible", label: t("VisibleTo"), type: "audience", value: attribute?.visible ?? "gm", players: store.view.players },
      ],
      cancel: () => shell.panel(null),
      remove: attribute && (async () => {
        shell.panel(null);
        await shell.run(() => commands.editDefinition((d) => removeItem(d, "attributes", attribute.id)));
      }),
      save: async (values) => {
        if (!values.name) return;
        shell.panel(null);
        await shell.run(() => commands.editDefinition((d) =>
          attribute ? updateItem(d, "attributes", attribute.id, values) : addItem(d, "attributes", values).definition));
      },
    }));
  }

  function row(view, attribute) {
    const active = view.heat?.id === attribute.id;
    const toggle = legendRow({
      name: attribute.name,
      color: attribute.to,
      on: active,
      extra: shell.canEdit() ? mark(t, attribute.visible) : "",
      data: { "data-heat": attribute.id },
      onclick: () => apply({ ...store.filters, heat: active ? null : attribute.id }),
    });
    const scale = el("div", { class: "cm-scale" },
      el("i", { style: `background:linear-gradient(90deg,${attribute.from},${attribute.to})` }),
      el("span", {}, String(attribute.min)),
      el("span", {}, String(attribute.max)));
    // By limit gives each one value; shaded shows how it varies across the map.
    const way = (shaded, text) =>
      button(text, () => apply({ ...store.filters, shaded }), {
        class: `cm-way${!!view.filters.shaded === shaded ? " cm-primary" : ""}`,
        "data-shaded": String(shaded),
      });
    return el("div", { class: "cm-layer" },
      el("div", { class: "cm-line" },
        toggle,
        shell.state.edit ? button("✎", () => edit(attribute), { class: "cm-icon", title: t("EditAttribute") }) : null),
      active ? [scale, el("div", { class: "cm-actions cm-ways" }, way(false, t("ByLimit")), way(true, t("Shaded")))] : null);
  }

  return {
    draw(view) {
      if (!view.heat || !view.filters.shaded) return surface.raster("heat-shade", 1, null);
      // Only the map, the attribute and the private pins change the shading; the
      // sliders and switches of the legend leave it be.
      const key = `${view.heat.id} ${view.filters.privatePins} ${view.turn?.id}`;
      if (made?.snapshot !== store.snapshot || made.key !== key) {
        const grid = makeGrid(camera.sceneBox(), SHADE_CELLS);
        made = { snapshot: store.snapshot, key, image: heatImage(view, view.heat, grid) };
      }
      surface.raster("heat-shade", 1, made.image);
    },
    closed() {
      made = null;
    },
    legend(view) {
      if (!view.attributes.length && !shell.state.edit) return [];
      return {
        order: 20,
        title: t("Attributes"),
        add: shell.state.edit ? addButton(t("NewAttribute"), () => edit(null), "cm-new-attribute") : null,
        nodes: view.attributes.map((attribute) => row(view, attribute)),
      };
    },
  };
}
