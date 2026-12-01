/* The editor of an entry: the same for limits, routes and places. */

import { addLink } from "../../core/entry.js";
import { audienceField, usual } from "../../ui/audience.js";
import { barrierField } from "../../ui/barrier.js";
import { button, el } from "../../ui/dom.js";
import { field } from "../../ui/form.js";
import { valueRows } from "../../ui/values.js";

export function entryEditor(item, { t, view, shell, commands, documents, newId }) {
  const ref = { type: item.type, id: item.id };
  const update = (changes) => shell.run(() => commands.update(ref, changes));
  const audience = (name, value, change, choices) =>
    audienceField({ t, name, value, players: view.players, change, choices });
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
    el("div", { class: "cm-field" }, el("span", {}, t("VisibleTo")),
      audience("visible", item.visible, (visible) => update({ visible }))),
  ];

  /* the types and the picture of a place */
  const kinds = item.type === "place" && !item.influence && view.types.length
    ? [
        el("h3", {}, t("PlaceTypes")),
        el("div", { class: "cm-types" }, view.types.map((type) =>
          el("label", {},
            el("input", {
              type: "checkbox", name: `type-${type.id}`, checked: item.types.includes(type.id),
              onchange: (e) => update({
                types: e.target.checked ? [...item.types, type.id] : item.types.filter((id) => id !== type.id),
              }),
            }),
            el("span", { style: `--c:${type.color}` }, type.name)))),
      ]
    : [];
  const look = item.type === "place"
    ? el("div", { class: "cm-field" }, el("span", {}, t("OwnPicture")),
        el("div", { class: "cm-image" },
          input(item.icon ?? "", (icon) => update({ icon: icon || null }), { name: "icon", type: "text" }),
          button(t("Browse"), () => documents.pickImage((path) => update({ icon: path })), { class: "cm-data" })))
    : null;

  /* free fields */
  const setField = (i, changes) => update({ fields: item.fields.map((f, j) => (j === i ? { ...f, ...changes } : f)) });
  const fields = [
    el("h3", {}, t("Facts")),
    ...item.fields.map((f, i) => el("div", { class: "cm-pair", "data-field": String(i) },
      input(f.label, (label) => label && setField(i, { label }), { name: "field-label", "aria-label": t("Label") }),
      input(f.value, (value) => setField(i, { value }), { name: "field-value", "aria-label": t("Value") }),
      audience("field-visible", f.visible, (visible) => setField(i, { visible })),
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
      audience("link-visible", link.visible, (visible) => setLink(link.id, { visible })),
      button("✕", () => update({ links: item.links.filter((l) => l.id !== link.id) }), { class: "cm-icon", title: t("Remove") }),
      link.type === "Scene"
        ? el("div", { class: "cm-field" }, el("span", {}, t("WhoTravels")),
            audience("link-travel", link.travel ?? "", (travel) => setLink(link.id, { travel: travel === "" ? null : travel }),
              [["", t("WorldDefault")], ["gm", t("GmOnlyChoice")], ["players", t("Players")], usual(t)[2]]))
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
        // Influence may be kept inside the limit of one type that holds the pin.
        seed
          ? field(t("KeepInside"), select(seed.clip ?? "", [["", t("NotKept")], ...view.layers.map((l) => [l.id, l.name])],
              (clip) => update({ influence: { ...seed, clip: clip || null } }), { name: "clip" }))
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

  /* what a limit or a route does to influence */
  const barrier = item.type !== "place" && view.zones.length
    ? [
        el("h3", {}, t("ToInfluence")),
        barrierField({
          t, value: item.barrier, zones: view.zones, follows: item.type === "route",
          change: (next) => update({ barrier: next }),
        }),
      ]
    : [];

  return el("div", { class: "cm-editor" }, basics, look, kinds, influence, barrier, values, fields, links);
}
