/* The reader's pages: the atlas, a limit, a route, a place. */

import { restricted } from "../../core/audience.js";
import { entryFor } from "../../core/entry.js";
import { along, length } from "../../core/geometry/line.js";
import { createMentions } from "../../core/mentions.js";
import { limitsAt, limitsCrossed, nearby, neighbours, placesIn, routesThrough } from "../../core/places.js";
import { limitStats } from "../../core/stats.js";
import { button, el } from "../../ui/dom.js";
import { heading } from "../../ui/form.js";
import { meters } from "../../ui/meters.js";
import { linkSections, picture } from "./links.js";

const section = (title, nodes) =>
  nodes.length ? el("section", { "data-group": title }, el("h3", {}, title), nodes) : null;

// Influence seeds are not listed among places: they are many and unnamed.
const plain = (places) => places.filter((p) => !p.influence);

// A place within this many map pixels of a route lies along it.
const ON_ROUTE = 40;

const far = (route, scale) =>
  `${Number((length(route.points) / scale.pixelsPerUnit).toPrecision(3))} ${scale.units}`;

// Turn the names of other pages found in a text into links.
function linkNames(box, view, self, go) {
  const names = new Map(
    [...plain(view.all.places), ...view.all.routes, ...view.all.areas]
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
        // No address: Foundry opens every link that has one in a new window.
        : el("a", {
            class: "cm-mention", role: "link", tabindex: "0",
            onclick: () => go(part.route),
            onkeydown: (e) => e.key === "Enter" && go(part.route),
          }, part.text)));
  }
}

export function createPages(context) {
  const { t, shell, documents, go, peek, user } = context;

  const item = (route, name, meta = "", color = "") =>
    el("button", {
      type: "button", class: "cm-item", style: color ? `--c:${color}` : null,
      "data-go": `${route.type}:${route.id}`,
      onclick: () => go(route),
      onpointerenter: () => peek(route),
      onpointerleave: () => peek(null),
    }, el("i", {}), el("span", {}, name), el("em", {}, meta));
  const toItem = (other, meta = "") => item({ type: other.type, id: other.id }, other.name, meta, other.color);
  const byName = (items) => [...items].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

  // The page of the map that a journal link leads to, if it leads to one. A
  // link to a whole journal leads to the first limit described in it.
  function routeOf(uuid, view) {
    const items = [...view.all.areas, ...view.all.routes, ...plain(view.all.places)];
    const found = items.find((i) => i.page === uuid)
      ?? (/^JournalEntry\.[^.]+$/.test(uuid) ? items.find((i) => i.page?.startsWith(`${uuid}.`)) : null);
    return found ? { type: found.type, id: found.id } : null;
  }

  // `above` are the pictures the page shows of itself, not to be repeated.
  function description(target, view, editing, above = []) {
    const box = el("div", { class: "cm-prose" });
    const holder = el("div", { class: "cm-description" }, box);
    // Ahead of Foundry's own handling, a link to a page of the map stays in the
    // reader, and so in its history.
    box.addEventListener("click", (event) => {
      const link = event.target.closest("a.content-link");
      if (!link) {
        if (event.target.matches("img")) context.enlarge(event.target.getAttribute("src"));
        return;
      }
      const uuid = link.dataset.uuid ?? "";
      const journal = documents.journalPage(uuid);
      // A page of the map, else a journal page: both are read here. Anything
      // else opens as Foundry opens it.
      const route = routeOf(uuid, view) ?? (journal?.uuid ? { type: "journal", id: journal.uuid } : null);
      if (!route && !journal) return;
      event.preventDefault();
      event.stopPropagation();
      if (route) go(route);
      else shell.toast(t("MayNotOpen"));
    }, true);
    // The Gamemaster reveals or hides a secret block of the text.
    box.addEventListener("change", (event) => {
      if (!event.target.matches("secret-block")) return;
      event.stopPropagation();
      const block = event.target;
      shell.run(() => documents.toggleSecret(target.page, (content) => block.toggleRevealed(content)));
    });
    if (target.page) {
      documents.description(target.page).then((page) => {
        if (!page) return;
        box.innerHTML = page.html;
        for (const block of box.querySelectorAll("secret-block")) block.revealable = page.editable;
        const shown = new Set(above.map((path) => decodeURI(path)));
        for (const image of box.querySelectorAll("img")) {
          if (!shown.has(decodeURI(image.getAttribute("src") ?? ""))) continue;
          const holder = image.parentElement;
          image.remove();
          // A paragraph that held only the picture goes with it.
          if (holder !== box && !holder.textContent.trim() && !holder.children.length) holder.remove();
        }
        linkNames(box, view, target.id, go);
        context.filled();
      });
    } else context.filled();
    if (editing) {
      holder.append(el("div", { class: "cm-actions" },
        button(target.page ? t("EditDescription") : t("WriteDescription"), () => context.describe(target), { class: "cm-data cm-describe" })));
    }
    return holder;
  }

  // What the Gamemaster is told of an entry some players do not see.
  function seenBy(visible, players) {
    const names = players.filter((p) => Array.isArray(visible) && visible.includes(p.id)).map((p) => p.name);
    return names.length ? t("SeenBy", { names: names.join(", ") }) : t("HiddenFromPlayers");
  }

  const facts = (entry) =>
    entry.fields.length
      ? el("dl", {}, entry.fields.flatMap((f) => [el("dt", {}, f.label), el("dd", {}, f.value)]))
      : null;

  const percent = (share) => `${Math.round(share * 100)}%`;
  let statsOpen = false;

  // How a share has moved since an earlier turn, in points of a hundred.
  function moved(share, before) {
    const points = Math.round((share - before) * 100);
    return points ? el("small", { class: points > 0 ? "cm-up" : "cm-down" }, ` ${points > 0 ? "+" : "−"}${Math.abs(points)}`) : null;
  }

  /** Who holds how much of a limit, and how its attributes run across it. */
  function statistics(area, view) {
    const { zones, attributes } = limitStats(view, area);
    if (!zones.length && !attributes.length) return null;
    // Against the turn before the one shown, or the last turn from the present.
    const past = context.past();
    const then = past && limitStats(past.view, past.view.all.areas.find((a) => a.id === area.id) ?? area);
    const was = (zone, faction) =>
      then.zones.find((z) => z.zone.id === zone.id)?.shares.find((s) => s.faction === faction)?.share ?? 0;
    const bar = (name, share, color, extra = {}, change = null) =>
      el("div", { class: "cm-share", ...extra },
        el("span", {}, name), el("em", {}, percent(share), change),
        el("i", {}, el("s", { style: `width:${share * 100}%;background:${color}` })));
    // Folded, it still says who dominates, and leaves the page to the text.
    // Where more is held out of sight than by any faction seen, nobody is named.
    const leads = ({ shares, unknown }) => shares[0].share >= unknown;
    const lead = zones[0] && leads(zones[0]) && view.factions.find((f) => f.id === zones[0].shares[0].faction);
    return el("details", { "data-group": "Statistics", class: "cm-stats", open: statsOpen, ontoggle: (e) => (statsOpen = e.target.open) },
      el("summary", {},
        el("h3", {}, t("Statistics")),
        lead ? el("span", { style: `color:${lead.color}` }, t("Dominant", { name: lead.name })) : null),
      zones.map(({ zone, shares, contested, free, unknown }) => {
        const named = shares.map((s) => ({ ...s, faction: view.factions.find((f) => f.id === s.faction) }));
        const dominant = leads({ shares, unknown })
          ? t("Dominant", { name: named[0].faction?.name ?? "—" })
          : t("DominantUnknown");
        return el("div", { "data-stats": zone.id },
          el("p", { class: "cm-dominant" }, `${zone.name}: ${dominant}`),
          past ? el("p", { class: "cm-since" }, t("Since", { name: past.name })) : null,
          named.slice(0, 6).map((s) => bar(s.faction?.name ?? "—", s.share, s.faction?.color ?? "#888888", {},
            past ? moved(s.share, was(zone, s.faction?.id)) : null)),
          contested > 0.005 ? bar(t("Contested"), contested, "#ffffff", { "data-contested": "true" }) : null,
          unknown > 0.005 ? bar(t("Unknown"), unknown, "#9a9ab0", { "data-unknown": "true" }) : null,
          free > 0.005 ? bar(t("Unheld"), free, "#555566", { "data-unheld": "true" }) : null);
      }),
      attributes.map(({ attribute, average, lowest, highest }) =>
        el("p", { class: "cm-across", "data-across": attribute.id },
          el("b", {}, attribute.name),
          el("span", {}, t("Across", { average, lowest, highest })))));
  }

  return {
    atlas(view) {
      return el("div", {},
        heading(t("Atlas"), context.mapName()),
        view.layers.map((layer) => section(layer.name,
          view.all.areas.filter((a) => a.layer === layer.id)
            .sort((a, b) => a.name.localeCompare(b.name))
            .map((a) => toItem(a)))),
        view.routeTypes.map((type) => section(type.name,
          byName(view.all.routes.filter((r) => r.layer === type.id)).map((r) => toItem(r)))),
        section(t("Places"), plain(view.all.places).sort((a, b) => a.name.localeCompare(b.name)).slice(0, 200).map((p) => toItem(p))));
    },

    /** A journal page that is no limit, route or place of the map. */
    journal(page, view) {
      return el("div", {},
        heading(t("Journal"), page.name),
        el("div", { class: "cm-actions" },
          button(t("OpenInFoundry"), () => documents.open(page.uuid), { class: "cm-data cm-open-journal" })),
        description({ page: page.uuid, id: page.uuid }, view, false));
    },

    /** Everything about a limit, a route or a place that this user may see. */
    entry(target, view, { editing, editor, tools, actions }) {
      const entry = entryFor(target, user());
      const types = target.type === "route" ? view.routeTypes : view.layers;
      const type = target.type === "place" ? null : types.find((l) => l.id === target.layer);
      const hero = entry.links.find((l) => l.type === "image");
      const seed = target.influence;
      const zone = seed && view.zones.find((z) => z.id === seed.layer);
      const faction = seed && view.factions.find((f) => f.id === seed.faction);
      const head = heading(type?.name ?? zone?.name ?? t("Place"), target.name);
      const tags = target.type === "place" && !seed
        ? view.types.filter((kind) => target.types.includes(kind.id))
        : [];
      const route = target.type === "route" ? target : null;
      const body = [
        hero && !editing ? picture(hero.path, hero.label, context.enlarge, "cm-hero") : null,
        head,
        user().isGM && restricted(target.visible)
          ? el("p", { class: "cm-note cm-seen-by" }, seenBy(target.visible, view.players))
          : null,
        el("div", { class: "cm-actions" }, actions),
        tools,
        // The Gamemaster is told what stands against influence.
        user().isGM && target.barrier && target.barrier.effect !== "none"
          ? el("div", { class: "cm-tags" }, el("span", { class: "cm-tag cm-barrier-tag", style: "--c:#ff2a6d" },
              target.barrier.effect === "block" ? t("BlocksInfluence") : t("LetsThrough", { pass: target.barrier.pass })))
          : null,
        tags.length
          ? el("div", { class: "cm-tags" }, tags.map((kind) => el("span", { class: "cm-tag", style: `--c:${kind.color}` }, kind.name)))
          : null,
        route && view.scale
          ? el("div", { class: "cm-tags" }, el("span", { class: "cm-tag cm-length", style: `--c:${route.color}` }, far(route, view.scale)))
          : null,
      ];
      const values = meters(view, target);
      if (editing) return el("div", {}, body, values, description(target, view, true), editor);

      const inside = target.type === "limit" ? placesIn(target, plain(view.all.places)) : [];
      const around = target.type === "limit" ? neighbours(target, view.all.areas) : [];
      const here = target.type === "place" ? limitsAt(view.all.areas, target) : [];
      const typeName = (list, other) => list.find((l) => l.id === other.layer)?.name;
      return el("div", {},
        body,
        faction
          ? el("div", { class: "cm-tags" },
              el("span", { class: "cm-tag", style: `--c:${faction.color}` }, faction.name),
              view.scale && zone.mode !== "voronoi"
                ? el("span", { class: "cm-tag" }, `${zone.radiusPerPin && seed.radius ? seed.radius : zone.radius} ${view.scale.units}`)
                : null)
          : null,
        values,
        facts(entry),
        target.type === "limit" ? statistics(target, view) : null,
        description(target, view, false, entry.links.filter((l) => l.type === "image").map((l) => l.path)),
        // The picture at the head of the page is not listed again below.
        linkSections(entry.links.filter((l) => l !== hero), context),
        section(t("PlacesHere"), inside.map((p) => toItem(p))),
        section(t("PartOf"), here.map((a) => toItem(a, typeName(view.layers, a)))),
        section(t("Crosses"), route ? limitsCrossed(view.all.areas, route).map((a) => toItem(a, typeName(view.layers, a))) : []),
        section(t("AlongRoute"), route ? along(route.points, plain(view.all.places), ON_ROUTE).map((p) => toItem(p)) : []),
        section(t("RoutesHere"), target.type === "limit"
          ? byName(routesThrough(target, view.all.routes)).map((r) => toItem(r, typeName(view.routeTypes, r)))
          : []),
        section(t("NextTo"), around.map((a) => toItem(a))),
        section(t("Nearby"), target.type === "place" ? nearby(target, plain(view.all.places)).map((p) => toItem(p)) : []));
    },
  };
}
