/*
 * The reader beside the map: the atlas, limits, routes and places, linked to one
 * another with history; for the Gamemaster, their editor and the drop of
 * documents onto them.
 */

import { restricted } from "../../core/audience.js";
import { addLink, linkFrom } from "../../core/entry.js";
import { closest, length, pointAt } from "../../core/geometry/line.js";
import { labelPoint } from "../../core/geometry/shapes.js";
import { createNavigation } from "../../core/navigation.js";
import { buildView } from "../../core/view.js";
import { limitsAt } from "../../core/places.js";
import { button, el } from "../../ui/dom.js";
import { entryEditor } from "./editor.js";
import { createPages } from "./pages.js";

const PAGES = ["atlas", "limit", "route", "place", "journal"];

export function codexFeature({ t, store, shell, camera, surface, commands, documents, registry, user, travelDefault, travel }) {
  const nav = createNavigation();
  let editing = false;
  let peeked = null;
  let shown = false;
  let following = false; // a step through history must not add to it
  let returning = null; // how far down a page was left, while it comes back
  const left = new Map(); // route -> how far down it was left
  const keyOf = (route) => `${route.type}:${route.id}`;
  const scrolled = () => document.querySelector("#citymap .cm-page");
  const leave = () => {
    const page = scrolled();
    if (shown && page && nav.current) left.set(keyOf(nav.current), page.scrollTop);
  };

  const newId = () => `l${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
  // A turn looked at is the past, and is not edited.
  const canEdit = () => shell.canEdit() && !store.view.turn;
  const LISTS = { limit: "areas", route: "routes", place: "places" };
  const find = (route) => store.view.all[LISTS[route.type]].find((item) => item.id === route.id);
  const go = (route) => shell.select(route);
  const step = (n) => {
    leave();
    const route = nav.step(n);
    if (!route) return;
    following = true;
    returning = left.get(keyOf(route)) ?? 0;
    shell.select(route);
    following = false;
  };

  function enlarge(src) {
    const box = el("button", { type: "button", class: "cm-lightbox", onclick: () => box.remove() },
      el("img", { src, alt: "" }), el("span", {}, t("CloseImage")));
    document.querySelector("#citymap").append(box);
  }

  const pages = createPages({
    t, shell, documents, user, travelDefault, travel, enlarge, go,
    // A text arrives after its page: only then can the place left be found again.
    filled: () => {
      if (returning !== null && scrolled()) scrolled().scrollTop = returning;
      returning = null;
    },
    mapName: () => store.snapshot.name,
    // The map at the turn before the one shown; from the present, at the last.
    past: () => {
      const { turns, turn } = store.view;
      const before = turn ? turns[turns.findIndex((item) => item.id === turn.id) - 1] : turns.at(-1);
      return before
        ? { name: before.name, view: buildView(store.snapshot, user(), { ...store.filters, turn: before.id }) }
        : null;
    },
    peek: (route) => {
      peeked = route;
      shell.redraw();
    },
    describe: async (target) => {
      const uuid = await shell.run(async () => {
        const page = await commands.describe({ type: target.type, id: target.id });
        await documents.editPage(page);
      });
      return uuid;
    },
  });

  function render({ keepScroll = true } = {}) {
    const route = nav.current;
    if (!shown || !route) return;
    const view = store.view;
    const journal = route.type === "journal" ? documents.journalPage(route.id) : null;
    const target = ["atlas", "journal"].includes(route.type) ? null : find(route);
    if (route.type !== "atlas" && !target && !journal?.uuid) return shell.select(null);
    const inEdit = !!target && canEdit() && (editing || shell.state.edit);

    const crumbs = [[{ type: "atlas", id: "" }, t("Atlas")]];
    if (target?.type === "place") {
      const area = limitsAt(view.all.areas, target)[0];
      if (area) crumbs.push([{ type: "limit", id: area.id }, area.name]);
    }
    if (target) crumbs.push([route, target.name]);
    if (journal) crumbs.push([route, journal.name]);

    const bar = el("nav", { class: "cm-bar" },
      el("div", { class: "cm-steps" },
        button(`◂ ${t("Back")}`, () => step(-1), { class: "cm-step cm-back", title: t("BackHint"), disabled: !nav.can(-1) }),
        button(`${t("Forward")} ▸`, () => step(1), { class: "cm-step cm-forward", title: t("ForwardHint"), disabled: !nav.can(1) }),
        button("✕", () => shell.select(null), { class: "cm-icon cm-close-reader", title: t("Close") })),
      el("ol", {}, crumbs.map(([to, name]) => el("li", {}, el("button", { type: "button", onclick: () => go(to) }, name)))));

    const body = target
      ? pages.entry(target, view, {
          editing: inEdit,
          editor: inEdit && entryEditor(target, { t, view, shell, commands, documents, newId }),
          tools: registry.collect("tools", route),
          actions: [
            ...registry.collect("actions", route),
            canEdit() && !shell.state.edit
              ? button(editing ? t("Done") : t("EditEntry"), () => { editing = !editing; render(); }, { class: "cm-data cm-edit-entry" })
              : null,
            canEdit() && restricted(target.visible)
              ? button(t("Reveal"), () => shell.run(() => commands.update(route, { visible: "all" })), { class: "cm-data cm-reveal" })
              : null,
            inEdit
              ? button(t("Delete"), async () => {
                  shell.select(null);
                  if (await shell.run(() => commands.remove(route))) shell.toast(t("Deleted"), t("Undo"), () => shell.history.undo());
                }, { class: "cm-harm cm-delete" })
              : null,
          ],
        })
      : journal ? pages.journal(journal, view) : pages.atlas(view);

    const old = document.querySelector("#citymap .cm-page");
    const scroll = keepScroll ? old?.scrollTop ?? 0 : 0;
    const page = el("div", { class: "cm-page", "data-page": `${route.type}:${route.id}` }, body);
    // Documents dropped on the page link to it.
    const reader = el("div", {
      class: "cm-reader",
      ondragover: (e) => e.preventDefault(),
      ondrop: (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (target) link(target, e);
      },
    }, bar, page);
    const focus = focused();
    shell.panel(reader);
    page.scrollTop = keepScroll ? scroll : returning ?? 0;
    if (keepScroll) refocus(page, focus);
  }

  // The field in use survives a redraw, with what is being typed in it.
  function focused() {
    const node = document.activeElement;
    if (!node?.matches?.("#citymap .cm-page [name]")) return null;
    const row = node.closest("[data-field], [data-edit-link]");
    const scope = row?.dataset.field !== undefined
      ? `[data-field="${row.dataset.field}"] `
      : row ? `[data-edit-link="${row.dataset.editLink}"] ` : "";
    const typed = node.dataset.base !== undefined && node.value !== node.dataset.base;
    return { selector: `${scope}[name="${node.name}"]`, typed: typed ? node.value : null };
  }
  function refocus(page, focus) {
    const node = focus && page.querySelector(focus.selector);
    if (!node) return;
    if (focus.typed !== null) node.value = focus.typed;
    node.focus({ preventScroll: true });
  }

  async function link(target, event) {
    if (!canEdit()) return;
    const found = await documents.describeDrop(documents.dragData(event));
    const made = found && linkFrom(found, found.name, newId());
    if (!made) return shell.toast(t("CannotLink"));
    const links = addLink(target.links, made);
    if (links === target.links) return shell.toast(t("AlreadyLinked"));
    if (await shell.run(() => commands.update({ type: target.type, id: target.id }, { links }))) {
      shell.toast(t("Linked", { name: made.label, target: target.name }));
    }
  }

  return {
    selected(route) {
      peeked = null;
      if (!following) {
        leave();
        returning = null;
      }
      shown = !!route && PAGES.includes(route.type);
      document.querySelector("#citymap")?.classList.toggle("cm-reading", shown);
      if (!shown) return;
      if (nav.current?.id !== route.id) editing = false;
      if (!following) nav.go(route);
      render({ keepScroll: false });
    },
    changed() {
      if (shown) render();
    },
    mode() {
      if (shown) requestAnimationFrame(() => render());
    },
    closed() {
      nav.clear();
      left.clear();
      returning = null;
      shown = editing = false;
      peeked = null;
    },
    draw() {
      const g = surface.graphics("peek", 50);
      const target = peeked && LISTS[peeked.type] && find(peeked);
      if (!target) return;
      const at = target.type === "place" ? target
        : target.type === "route" ? pointAt(target.points, length(target.points) / 2)
        : labelPoint(target.shapes);
      if (!at) return;
      g.lineStyle(surface.pixels(3), 0xfcee0a, 1);
      g.drawCircle(at.x, at.y, surface.pixels(24));
      g.lineStyle(0);
    },
    drop(world, event) {
      if (!canEdit()) return false;
      const reach = 16 / camera.scale;
      const target =
        store.view.places.find((p) => Math.hypot(p.x - world.x, p.y - world.y) <= reach) ??
        store.view.routes.find((r) => closest(r.points, world.x, world.y).distance <= reach) ??
        limitsAt(store.view.areas, world)[0];
      if (target) link(target, event);
      else shell.toast(t("DropOnSomething"));
      return true;
    },
    travelHistory(n) {
      if (!shown) return false;
      step(n);
      return true;
    },
    key(event) {
      if (!shown) return false;
      if (event.altKey && event.code === "ArrowLeft") step(-1);
      else if (event.altKey && event.code === "ArrowRight") step(1);
      else if (event.code === "Backspace") step(-1);
      else return false;
      return true;
    },
  };
}
