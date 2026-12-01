/* The editor of an entry: the same for limits, routes and places. */

import { addLink } from "../../core/entry.js";
import { button, el } from "../../ui/dom.js";
import { field } from "../../ui/form.js";
import { valueRows } from "../../ui/values.js";

export function entryEditor(item, { t, view, shell, commands, documents, newId }) {
  const ref = { type: item.type, id: item.id };
  const update = (changes) => shell.run(() => commands.update(ref, changes));
  const visibility = () => [["all", t("Everyone")], ["gm", t("GmOnlyChoice")]];
  const select = (value, options, change, props = {}) =>
    el("select", { ...props, onchange: (e) => change(e.target.value) },
      options.map(([id, text]) => el("option", { value: id, selected: id === value }, text)));
  const input = (value, change, props = {}) =>
    el("input", { value, "data-base": value, ...props, onchange: (e) => change(e.target.value.trim()) });

  const basics = [
    field(t("Name"), input(item.name, (name) => name && update({ name }), { name: "name", maxLength: 80 })),
    item.type === "place"
      ? null
      : field(t("Type"), select(item.layer, (item.type === "route" ? view.routeTypes : view.layers).map((l) => [l.id, l.name]),
          (layer) => update({ layer }), { name: "layer" })),
    field(t("Colour"), input(item.color.slice(0, 7), (color) => update({ color }), { name: "color", type: "color" })),
    // A route with a colour of its own may go back to its type's.
    item.type === "route" && item.own
      ? el("div", { class: "cm-actions" }, button(t("TypeColour"), () => update({ color: null }), { class: "cm-type-colour" }))
      : null,
    field(t("VisibleTo"), select(item.visible, visibility(), (visible) => update({ visible }), { name: "visible" })),
  ];

  /* free fields */
  const setField = (i, changes) => update({ fields: item.fields.map((f, j) => (j === i ? { ...f, ...changes } : f)) });
  const fields = [
    el("h3", {}, t("Facts")),
    ...item.fields.map((f, i) => el("div", { class: "cm-pair", "data-field": String(i) },
      input(f.label, (label) => label && setField(i, { label }), { name: "field-label", "aria-label": t("Label") }),
      input(f.value, (value) => setField(i, { value }), { name: "field-value", "aria-label": t("Value") }),
      select(f.visible, visibility(), (visible) => setField(i, { visible }), { name: "field-visible" }),
      button("✕", () => update({ fields: item.fields.filter((_, j) => j !== i) }), { class: "cm-icon", title: t("Remove") }))),
    el("div", { class: "cm-actions" }, button(t("AddFact"), () =>
      update({ fields: [...item.fields, { label: t("Fact"), value: "", visible: "all" }] }), { class: "cm-add-fact" })),
  ];

  /* links */
  const setLink = (id, changes) => update({ links: item.links.map((l) => (l.id === id ? { ...l, ...changes } : l)) });
  const links = [
    el("h3", {}, t("Links")),
    ...item.links.map((link) => el("div", { class: "cm-pair", "data-edit-link": link.id },
      el("em", {}, t(`LinkType.${link.type}`)),
      input(link.label, (label) => label && setLink(link.id, { label }), { name: "link-label", "aria-label": t("Label") }),
      select(link.visible, visibility(), (visible) => setLink(link.id, { visible }), { name: "link-visible" }),
      button("✕", () => update({ links: item.links.filter((l) => l.id !== link.id) }), { class: "cm-icon", title: t("Remove") }),
      link.type === "Scene"
        ? field(t("WhoTravels"), select(link.travel ?? "", [["", t("WorldDefault")], ["gm", t("GmOnlyChoice")], ["players", t("Players")]],
            (travel) => setLink(link.id, { travel: travel || null }), { name: "link-travel" }))
        : null)),
    el("p", { class: "cm-drop" }, t("DropHint")),
    el("div", { class: "cm-actions" }, button(t("AddPicture"), () => documents.pickImage((path) =>
      update({
        links: addLink(item.links, {
          id: newId(), type: "image", path, uuid: null, visible: "all", travel: null,
          label: decodeURIComponent(path.split("/").pop().replace(/\.\w+$/, "")),
        }),
      })), { class: "cm-data" })),
  ];

  /* influence: a place becomes a seed by choosing a zone and a faction */
  const seed = item.influence;
  const zone = seed && view.zones.find((z) => z.id === seed.layer);
  const influence = item.type === "place" && view.zones.length && view.factions.length
    ? [
        el("h3", {}, t("Influence")),
        field(t("Zone"), select(seed?.layer ?? "", [["", t("NoZone")], ...view.zones.map((z) => [z.id, z.name])],
          (layer) => update({ influence: layer ? { layer, faction: seed?.faction ?? view.factions[0].id, radius: seed?.radius ?? null } : null }), { name: "zone" })),
        seed
          ? field(t("Faction"), select(seed.faction, view.factions.map((f) => [f.id, f.name]),
              (faction) => update({ influence: { ...seed, faction } }), { name: "faction" }))
          : null,
        seed && zone?.radiusPerPin
          ? field(view.scale ? `${t("Radius")} (${view.scale.units})` : t("Radius"), el("input", {
              type: "number", step: "any", min: 0, name: "radius", value: seed.radius ?? "", placeholder: String(zone.radius),
              "data-base": String(seed.radius ?? ""),
              onchange: (e) => update({ influence: { ...seed, radius: Number(e.target.value) > 0 ? Number(e.target.value) : null } }),
            }))
          : null,
      ]
    : [];

  const kind = item.type !== "place" ? item.type : item.influence ? "seed" : "place";
  const values = view.attributes.length
    ? [
        el("h3", {}, t("Attributes")),
        valueRows({
          t, kind, attributes: view.attributes, values: item.values, scale: view.scale,
          under: view.routeTypes.find((type) => item.type === "route" && type.id === item.layer)?.values,
          change: (id, next) => update({ values: { [id]: next } }),
        }),
      ]
    : [];

  return el("div", { class: "cm-editor" }, basics, influence, values, fields, links);
}
