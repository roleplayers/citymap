/* The reader's pages: the atlas, a limit, a place. */

import { entryFor } from "../../core/entry.js";
import { heatColor, heatValue, position } from "../../core/heat.js";
import { createMentions } from "../../core/mentions.js";
import { limitsAt, nearby, neighbours, placesIn } from "../../core/places.js";
import { button, el } from "../../ui/dom.js";
import { heading } from "../../ui/form.js";
import { linkSections, picture } from "./links.js";

const section = (title, nodes) =>
  nodes.length ? el("section", { "data-group": title }, el("h3", {}, title), nodes) : null;

// Influence seeds are not listed among places: they are many and unnamed.
const plain = (places) => places.filter((p) => !p.influence);

// Turn the names of other pages found in a text into links.
function linkNames(box, view, self, go) {
  const names = new Map(
    [...plain(view.all.places), ...view.all.areas]
      .filter((i) => i.id !== self)
      .map((i) => [i.name, { type: i.type, id: i.id }]),
  );
  const split = createMentions(names);
  const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) if (!walker.currentNode.parentElement.closest("a")) nodes.push(walker.currentNode);
  for (const node of nodes) {
    const parts = split(node.textContent);
    if (parts.every((p) => typeof p === "string")) continue;
    node.replaceWith(...parts.map((part) =>
      typeof part === "string"
        ? part
        : el("a", { href: "#", class: "cm-mention", onclick: (e) => { e.preventDefault(); go(part.route); } }, part.text)));
  }
}

export function createPages(context) {
  const { t, documents, go, peek, user } = context;

  const item = (route, name, meta = "", color = "") =>
    el("button", {
      type: "button", class: "cm-item", style: color ? `--c:${color}` : null,
      "data-go": `${route.type}:${route.id}`,
      onclick: () => go(route),
      onpointerenter: () => peek(route),
      onpointerleave: () => peek(null),
    }, el("i", {}), el("span", {}, name), el("em", {}, meta));
  const toItem = (other, meta = "") => item({ type: other.type, id: other.id }, other.name, meta, other.color);

  function description(target, view, editing) {
    const box = el("div", { class: "cm-prose" });
    const holder = el("div", { class: "cm-description" }, box);
    if (target.page) {
      documents.description(target.page).then((page) => {
        if (!page) return;
        box.innerHTML = page.html;
        linkNames(box, view, target.id, go);
      });
    }
    if (editing) {
      holder.append(el("div", { class: "cm-actions" },
        button(target.page ? t("EditDescription") : t("WriteDescription"), () => context.describe(target), { class: "cm-data cm-describe" })));
    }
    return holder;
  }

  function heat(target, view) {
    return view.heatmaps
      .map((h) => ({ h, value: heatValue(target, h.id) }))
      .filter(({ value }) => value !== null)
      .map(({ h, value }) => el("div", { class: "cm-meter", "data-meter": h.id },
        el("span", {}, h.name),
        el("b", { style: `color:${heatColor(h, value)}` }, String(value)),
        el("i", {}, el("s", { style: `width:${position(h, value) * 100}%;background:${heatColor(h, value)}` }))));
  }

  const facts = (entry) =>
    entry.fields.length
      ? el("dl", {}, entry.fields.flatMap((f) => [el("dt", {}, f.label), el("dd", {}, f.value)]))
      : null;

  return {
    atlas(view) {
      return el("div", {},
        heading(t("Atlas"), context.mapName()),
        view.layers.map((layer) => section(layer.name,
          view.all.areas.filter((a) => a.layer === layer.id)
            .sort((a, b) => a.name.localeCompare(b.name))
            .map((a) => toItem(a)))),
        section(t("Places"), plain(view.all.places).sort((a, b) => a.name.localeCompare(b.name)).slice(0, 200).map((p) => toItem(p))));
    },

    /** Everything about a limit or a place that this user may see. */
    entry(target, view, { editing, editor, tools, actions }) {
      const entry = entryFor(target, user());
      const type = target.type === "limit" ? view.layers.find((l) => l.id === target.layer) : null;
      const hero = entry.links.find((l) => l.type === "image");
      const seed = target.influence;
      const zone = seed && view.zones.find((z) => z.id === seed.layer);
      const faction = seed && view.factions.find((f) => f.id === seed.faction);
      const head = heading(type?.name ?? zone?.name ?? t("Place"), target.name);
      const body = [
        hero && !editing ? picture(hero.path, hero.label, context.enlarge, "cm-hero") : null,
        head,
        target.visible === "gm" ? el("p", { class: "cm-note" }, t("HiddenFromPlayers")) : null,
        el("div", { class: "cm-actions" }, actions),
        tools,
      ];
      if (editing) return el("div", {}, body, description(target, view, true), editor);

      const inside = target.type === "limit" ? placesIn(target, plain(view.all.places)) : [];
      const around = target.type === "limit" ? neighbours(target, view.all.areas) : [];
      const here = target.type === "place" ? limitsAt(view.all.areas, target) : [];
      return el("div", {},
        body,
        faction
          ? el("div", { class: "cm-tags" },
              el("span", { class: "cm-tag", style: `--c:${faction.color}` }, faction.name),
              view.scale && zone.mode !== "voronoi"
                ? el("span", { class: "cm-tag" }, `${zone.radiusPerPin && seed.radius ? seed.radius : zone.radius} ${view.scale.units}`)
                : null)
          : null,
        heat(target, view),
        facts(entry),
        description(target, view, false),
        linkSections(entry.links, context),
        section(t("PlacesHere"), inside.map((p) => toItem(p))),
        section(t("PartOf"), here.map((a) => toItem(a, view.layers.find((l) => l.id === a.layer)?.name))),
        section(t("NextTo"), around.map((a) => toItem(a))),
        section(t("Nearby"), target.type === "place" ? nearby(target, plain(view.all.places)).map((p) => toItem(p)) : []));
    },
  };
}
