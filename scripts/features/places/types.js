/* The place types in the legend, and the form that makes and changes them. */

import { addItem, removeItem, updateItem } from "../../core/definition.js";
import { GLYPHS, glyph, isGlyph } from "../../core/icons.js";
import { toggleType, UNTYPED } from "../../core/view.js";
import { mark } from "../../ui/audience.js";
import { button, el } from "../../ui/dom.js";
import { form } from "../../ui/form.js";
import { legendRow } from "../../ui/legend.js";

export function createTypes({ t, store, shell, commands, documents, apply }) {
  function edit(type) {
    const used = type && store.snapshot.places.some((p) => p.types.includes(type.id));
    shell.select(null);
    shell.panel(form({
      t,
      kicker: t("PlaceType"),
      title: type ? type.name : t("NewPlaceType"),
      labels: { save: t("Save"), remove: t("Delete"), close: t("Close") },
      fields: [
        { name: "name", label: t("Name"), value: type?.name ?? "", required: true, maxLength: 60 },
        { name: "color", label: t("Colour"), type: "color", value: type?.color ?? "#00f0ff" },
        { name: "glyph", label: t("Icon"), value: isGlyph(type?.icon) ? type.icon : "", options: [["", t("NoIcon")], ...GLYPHS.map((g) => [glyph(g), t(`Glyph.${g}`)])] },
        { name: "picture", label: t("OwnPicture"), type: "image", value: isGlyph(type?.icon) ? "" : type?.icon ?? "", pick: documents.pickImage },
        { name: "visible", label: t("VisibleTo"), type: "audience", value: type?.visible ?? "all", players: store.view.players },
      ],
      cancel: () => shell.panel(null),
      remove: type && !used
        ? async () => {
            shell.panel(null);
            await shell.run(() => commands.editDefinition((d) => removeItem(d, "types", type.id)));
          }
        : null,
      save: async ({ name, color, glyph: shape, picture, visible }) => {
        if (!name) return;
        const data = { name, color, visible, icon: picture || shape || null };
        shell.panel(null);
        await shell.run(() => commands.editDefinition((d) =>
          type ? updateItem(d, "types", type.id, data) : addItem(d, "types", data).definition));
      },
    }));
  }

  function row(view, { id, name, color, count, on, extra = "" }) {
    const type = store.snapshot.definition.types.find((item) => item.id === id);
    return el("div", { class: "cm-line cm-type" },
      legendRow({
        name, color, count, on, extra,
        data: { "data-type": id || "none" },
        onclick: (event) => apply(toggleType(store.filters, view.types, id, { only: event.altKey })),
      }),
      shell.state.edit && type
        ? button("✎", () => edit(type), { class: "cm-icon", title: t("EditPlaceType"), "data-edit-type": id })
        : null);
  }

  return {
    add: () => edit(null),
    /** A row per type, and one for the places that have none. */
    rows(view) {
      if (!view.types.length || view.filters.places === false) return [];
      return [
        ...view.types.map((type) => row(view, { ...type, extra: shell.canEdit() ? mark(t, type.visible) : "" })),
        row(view, { id: UNTYPED, name: t("Untyped"), color: "#8a8a9c", count: view.untyped.count, on: view.untyped.on }),
      ];
    },
  };
}
