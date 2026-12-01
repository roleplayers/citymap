/* The place types in the legend, and the form that makes and changes them. */

import { addItem, removeItem, updateItem } from "../../core/definition.js";
import { GLYPHS, glyph, isGlyph } from "../../core/icons.js";
import { press, toggleType, UNTYPED } from "../../core/view.js";
import { mark } from "../../ui/audience.js";
import { button, el } from "../../ui/dom.js";
import { form, heading } from "../../ui/form.js";
import { legendRow } from "../../ui/legend.js";
import { members } from "../../ui/members.js";

export function createTypes({ t, store, shell, commands, documents, apply }) {
  // Influence pins belong to their zone, not to the places.
  const listed = (matches) =>
    store.view.all.places.filter((p) => !p.influence && matches(p));
  const list = (items) =>
    members({
      t, players: store.view.players, note: t("MembersNote"), items,
      change: (ids, visible) => shell.run(() => commands.setVisibility("place", ids, visible)),
    });

  /** The places of no type, which have no window of their own otherwise. */
  function editUntyped() {
    shell.select(null);
    shell.panel(el("div", { class: "cm-form" },
      button("✕", () => shell.panel(null), { class: "cm-close", title: t("Close") }),
      heading(t("Places"), t("Untyped")),
      list(listed((p) => !p.types.length))));
  }

  function edit(type) {
    const used = type && store.snapshot.places.some((p) => p.types.includes(type.id));
    shell.select(null);
    shell.panel(form({
      t,
      extra: type && list(listed((p) => p.types.includes(type.id))),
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
        solo: view.solo.types.includes(id),
        title: t("SoloHint"),
        onclick: (event) => apply(press(store.filters, store.view.solo, "types", id, event.shiftKey,
          (filters) => toggleType(filters, view.types, id))),
      }),
      shell.state.edit
        ? button("✎", () => (type ? edit(type) : editUntyped()),
            { class: "cm-icon", title: t("EditPlaceType"), "data-edit-type": id || "none" })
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
