/* Places: pins on the map, gathered when seen from far, moved in edit mode. */

import { restricted } from "../../core/audience.js";
import { isGlyph } from "../../core/icons.js";
import { cluster } from "../../core/places.js";
import { searchByName } from "../../core/view.js";
import { el } from "../../ui/dom.js";
import { addButton, legendRow } from "../../ui/legend.js";
import { createTypes } from "./types.js";

const REACH = 15; // screen pixels
const CLUSTER = 46;
const NEAR = 0.45; // from this zoom on, every pin stands alone
const hex = (color) => Number.parseInt(color.slice(1, 7), 16);

// Influence pins belong to their zone, not to the places.
function plain(view) {
  const seeds = new Set(view.zones.flatMap((zone) => zone.seeds.map((seed) => seed.id)));
  return view.all.places.filter((place) => !seeds.has(place.id));
}

export function placesFeature({ t, store, shell, camera, surface, commands, documents, apply }) {
  const types = createTypes({ t, store, shell, commands, documents, apply });
  let hover = null;
  let selected = null;
  let moving = null; // { id, x, y } while dragged

  const at = ({ x, y }) => (moving?.id === selected?.id ? moving : null) ?? { x, y };
  const spot = (place) => (moving?.id === place.id ? { ...place, x: moving.x, y: moving.y } : place);

  // The same groups for drawing and for the pointer.
  function groups() {
    const places = (store.view?.places ?? []).map(spot);
    const single = shell.state.edit || camera.scale >= NEAR;
    const chosen = places.filter((p) => p.id === selected);
    return [
      ...cluster(places.filter((p) => p.id !== selected), single ? 0 : CLUSTER / camera.scale),
      ...chosen.map((p) => ({ x: p.x, y: p.y, items: [p] })),
    ];
  }
  const under = (world) =>
    [...groups()].reverse().find((g) => Math.hypot(g.x - world.x, g.y - world.y) <= REACH / camera.scale);

  function diamond(g, x, y, r) {
    g.drawPolygon([x, y - r, x + r, y, x, y + r, x - r, y]);
  }

  // Only what the window shows is drawn: a map may hold many hundred places.
  function inView() {
    const from = camera.toWorld(0, 0);
    const to = camera.toWorld(innerWidth, innerHeight);
    const margin = 120 / camera.scale;
    return ({ x, y }) =>
      x > from.x - margin && x < to.x + margin && y > from.y - margin && y < to.y + margin;
  }

  function draw() {
    const g = surface.graphics("places", 20);
    const icons = surface.stamps("place-icons", 21, shell.redraw);
    const labels = surface.labels("place-names", 25);
    const px = surface.pixels;
    for (const group of groups().filter(inView())) {
      const { x, y, items } = group;
      if (items.length > 1) {
        g.lineStyle(px(2), hex(items[0].look.color), 1);
        g.beginFill(0x0a0a0f, 0.95);
        g.drawPolygon(Array.from({ length: 6 }, (_, i) => [x + px(14) * Math.cos((i * Math.PI) / 3), y + px(14) * Math.sin((i * Math.PI) / 3)]).flat());
        g.endFill();
        surface.label(labels, String(items.length), x, y, { size: 12, font: "CM Mono" });
        continue;
      }
      const place = items[0];
      const chosen = place.id === selected;
      const strong = chosen || place.id === hover;
      const { color, icon } = place.look;
      const radius = px(strong ? 15 : 11);
      if (!icon) {
        g.lineStyle(px(chosen ? 3 : 2), chosen ? 0xfcee0a : 0x0a0a0f, 1);
        g.beginFill(hex(color), 1);
        diamond(g, x, y, px(strong ? 13 : 9));
        g.endFill();
      } else if (isGlyph(icon)) {
        g.lineStyle(px(chosen ? 3 : 2), chosen ? 0xfcee0a : 0x0a0a0f, 1);
        g.beginFill(hex(color), 1);
        g.drawCircle(x, y, radius);
        g.endFill();
        icons.put(place.id, icon, x, y, radius * 1.35);
      } else {
        if (chosen) {
          g.lineStyle(px(3), 0xfcee0a, 1);
          g.drawCircle(x, y, radius * 1.15);
        }
        icons.put(place.id, icon, x, y, radius * 2.1);
      }
      // While editing, a white ring marks what some players do not see.
      if (shell.state.edit && restricted(place.visible)) {
        g.lineStyle(px(1), 0xffffff, 0.8);
        g.drawCircle(x, y, px(strong ? 19 : 15));
      }
      if (strong || camera.scale > 0.9) {
        surface.label(labels, place.name, x, y + px(24), { size: 12, font: "CM Tektur", color: chosen ? "#fcee0a" : "#ffffff" });
      }
    }
    g.lineStyle(0);
    icons.done();
  }

  const choose = (id, options) => shell.select({ type: "place", id }, options);

  async function create(world) {
    const created = await shell.run(() => commands.createPlace({ name: t("NewPlace"), x: world.x, y: world.y }));
    if (!created) return;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      choose(created.id, { frame: false });
      document.querySelector('#citymap [name="name"]')?.select();
    }));
  }

  return {
    draw,
    selected(route, { frame = true } = {}) {
      selected = route?.type === "place" ? route.id : null;
      const place = selected && store.view.all.places.find((p) => p.id === selected);
      if (place && frame) {
        // Once the page is open, so that it is counted as covering the map.
        requestAnimationFrame(() =>
          camera.frame({ x: place.x - 200, y: place.y - 120, width: 400, height: 240 }, shell.free(), Math.max(camera.scale, 0.8)));
      }
    },
    closed() {
      hover = selected = moving = null;
    },

    hover(world) {
      const group = under(world);
      const id = group?.items.length === 1 ? group.items[0].id : null;
      if (id !== hover) {
        hover = id;
        shell.redraw();
      }
      if (!group) return [];
      return [group.items.length > 1 ? { name: t("PlacesCount", { count: group.items.length }) } : group.items[0]];
    },
    grab(world) {
      if (!shell.state.edit) return [];
      const group = under(world);
      if (group?.items.length !== 1) return [];
      const place = group.items[0];
      const move = (p) => {
        moving = { id: place.id, x: p.x, y: p.y };
        shell.redraw();
      };
      return [{
        move,
        end: async (p, event, dragged) => {
          if (!dragged) return choose(place.id, { frame: false });
          move(p);
          await shell.run(() => commands.movePlace(place.id, p.x, p.y));
          requestAnimationFrame(() => requestAnimationFrame(() => {
            moving = null;
            shell.redraw();
          }));
        },
        cancel: () => (moving = null),
      }];
    },
    click(world, event) {
      const group = under(world);
      if (!group) return false;
      if (group.items.length > 1) camera.zoom(2.2, event.clientX, event.clientY);
      else choose(group.items[0].id);
      return true;
    },
    doubleClick: (world) => !!under(world),
    menu: (world) => (shell.state.edit ? [{ label: t("NewPlaceHere"), run: () => create(at(world)) }] : []),

    legend(view) {
      const { length } = plain(view);
      return {
        order: 30,
        title: t("Places"),
        add: shell.state.edit ? addButton(t("NewPlaceType"), types.add, "cm-new-place-type") : null,
        nodes: [el("div", { class: "cm-layer" }, legendRow({
          name: t("Places"),
          color: "#00f0ff",
          count: length,
          on: view.filters.places !== false,
          data: { "data-places": "true" },
          onclick: () => apply({ ...store.filters, places: store.filters.places === false }),
        }), types.rows(view))],
      };
    },
    search(text) {
      return searchByName(plain(store.view), text, 10).map((place) => ({
        name: place.name,
        meta: store.view.types.find((type) => type.id === place.types[0])?.name ?? t("Place"),
        run: () => choose(place.id),
      }));
    },
  };
}
