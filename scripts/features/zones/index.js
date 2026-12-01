/*
 * Zones of influence: territory computed from seeds, which are places with a
 * zone and a faction. Moving a seed redraws its zone; nothing computed is
 * stored.
 */

import { restricted } from "../../core/audience.js";
import { cells, contested, reach } from "../../core/geometry/influence.js";
import { fromGrid } from "../../core/scale.js";
import { searchByName } from "../../core/view.js";
import { drawMeasure, drawSeed, drawTerritory } from "./draw.js";
import { createForms } from "./forms.js";
import { zonesLegend } from "./legend.js";

const REACH = 13; // screen pixels

export function zonesFeature({ t, store, shell, camera, surface, commands, documents, apply, sceneGrid }) {
  let hover = null;
  let selected = null;
  let moving = null; // { id, x, y } while dragged
  let placing = null; // { layer, faction } while seeds are being placed
  let measure = null; // { from, to } while the scale is calibrated
  const cache = new Map(); // zone id -> computed territory
  const shared = new Map(); // what pairs of circles share
  let painted = null; // what the territory layer shows

  const faction = (id) => store.view.factions.find((f) => f.id === id);
  const colorOf = (id) => faction(id)?.color ?? "#888888";
  const shown = (id) => !(store.view.filters.factions ?? []).includes(id);
  const zonesOn = () => (store.view?.zones ?? []).filter((z) => z.on);
  const spot = (seed) => (moving?.id === seed.id ? { ...seed, x: moving.x, y: moving.y } : seed);

  /** The territory of a zone, computed again only when what shapes it changed. */
  function territory(zone) {
    const seeds = zone.seeds.map(spot).map((s) => ({
      id: s.id, x: s.x, y: s.y, faction: s.influence.faction,
      radius: reach(zone, s.influence, store.view.scale),
    }));
    const bounds = camera.sceneBox();
    const key = JSON.stringify([zone.mode, zone.overlap, bounds, seeds]);
    const known = cache.get(zone.id);
    if (known?.key === key) return known;
    const made = {
      key,
      seeds,
      cells: cells(seeds, zone.mode, bounds),
      contested: zone.mode !== "voronoi" && zone.overlap === "contested" ? contested(seeds, shared) : [],
    };
    cache.set(zone.id, made);
    return made;
  }

  // Seeds on the map, those on top last.
  const seeds = () =>
    zonesOn().flatMap((zone) =>
      zone.seeds.filter((s) => shown(s.influence.faction)).map((s) => ({ zone, seed: spot(s) })));
  const under = ({ x, y }) =>
    seeds().reverse().find(({ seed }) => Math.hypot(seed.x - x, seed.y - y) <= REACH / camera.scale);

  // Panning leaves the territory as it is: it is painted again only when its
  // shapes, colours or the zoom change.
  function paint(view) {
    const zones = zonesOn().map((zone) => ({ zone, ...territory(zone) }));
    const key = JSON.stringify([
      camera.scale, !!view.heat, view.filters.factions, view.factions.map((f) => f.color),
      zones.map((z) => [z.zone.id, z.zone.opacity, z.key]),
    ]);
    if (key === painted) return;
    painted = key;
    const g = surface.graphics("zones", 2);
    for (const found of zones) drawTerritory(g, surface, found, colorOf, shown, !!view.heat);
  }

  function draw(view) {
    paint(view);
    const pins = surface.graphics("seeds", 22);
    const icons = surface.stamps("seed-icons", 23, shell.redraw);
    const labels = surface.labels("seed-names", 27);
    for (const { zone, seed } of seeds()) {
      const chosen = seed.id === selected;
      const strong = seed.id === hover || moving?.id === seed.id;
      drawSeed(pins, surface, seed, {
        color: colorOf(seed.influence.faction),
        chosen,
        strong,
        // While editing, a wider ring marks what some players do not see.
        hidden: shell.state.edit && restricted(seed.visible),
        radius: zone.mode === "voronoi" ? 0 : reach(zone, seed.influence, view.scale),
        pictured: !!seed.look.icon,
      });
      if (seed.look.icon) {
        icons.put(seed.id, seed.look.icon, seed.x, seed.y, surface.pixels(chosen || strong ? 34 : 24));
      }
      if (chosen || strong) {
        surface.label(labels, seed.name, seed.x, seed.y + surface.pixels(24), { size: 12, font: "CM Tektur", color: chosen ? "#fcee0a" : "#ffffff" });
      }
    }
    icons.done();
    const line = surface.graphics("measure", 55);
    if (measure?.from) drawMeasure(line, surface, measure.from, measure.to);
  }

  /* ---- placing seeds and calibrating ------------------------------ */
  function stop() {
    if (!placing && !measure) return false;
    placing = measure = null;
    shell.cursor(null);
    shell.redraw();
    store.refresh();
    return true;
  }
  function place(zone, chosen) {
    const same = placing?.layer === zone.id && placing.faction === chosen.id;
    stop();
    if (same) return;
    if (!zone.on) apply({ ...store.filters, hidden: store.filters.hidden.filter((id) => id !== zone.id) });
    shell.select(null);
    placing = { layer: zone.id, faction: chosen.id, name: chosen.name };
    shell.cursor("crosshair");
    shell.toast(t("PlacingHint", { name: chosen.name }));
    store.refresh();
  }
  function startMeasure() {
    stop();
    shell.select(null);
    measure = { from: null, to: null };
    shell.cursor("crosshair");
    shell.toast(t("MeasureHint"));
  }
  async function useGrid() {
    const scale = fromGrid(sceneGrid());
    if (!scale) return shell.toast(t("BadScale"));
    await shell.run(() => commands.editDefinition((d) => ({ ...d, scale })));
  }

  const forms = createForms({ t, store, shell, commands, documents });
  const legend = zonesLegend({ t, store, shell, apply, forms, place, placing: () => placing, measure: startMeasure, useGrid });

  async function remove(id) {
    shell.select(null);
    if (await shell.run(() => commands.remove({ type: "place", id }))) {
      shell.toast(t("Deleted"), t("Undo"), () => shell.history.undo());
    }
  }

  return {
    draw,
    legend,
    selected(route) {
      selected = route?.type === "place" ? route.id : null;
      if (route) placing = measure = null;
    },
    mode(on) {
      if (!on) stop();
    },
    closed() {
      hover = selected = moving = placing = measure = painted = null;
      cache.clear();
      shared.clear();
    },
    hover(world) {
      if (measure?.from) {
        measure.to = world;
        shell.redraw();
        return [];
      }
      const found = under(world);
      if ((found?.seed.id ?? null) !== hover) {
        hover = found?.seed.id ?? null;
        shell.redraw();
      }
      return found ? [found.seed] : [];
    },
    grab(world) {
      if (!shell.state.edit || placing || measure) return [];
      const found = under(world);
      if (!found) return [];
      const { seed } = found;
      const move = (p) => {
        moving = { id: seed.id, x: p.x, y: p.y };
        shell.redraw();
      };
      return [{
        move,
        end: async (p, event, dragged) => {
          if (!dragged) return shell.select({ type: "place", id: seed.id }, { frame: false });
          move(p);
          await shell.run(() => commands.movePlace(seed.id, p.x, p.y));
          requestAnimationFrame(() => requestAnimationFrame(() => {
            moving = null;
            shell.redraw();
          }));
        },
        cancel: () => (moving = null),
      }];
    },
    click(world) {
      if (measure) {
        if (!measure.from) measure.from = world;
        else {
          const { from } = measure;
          stop();
          forms.scale(from, world);
        }
        shell.redraw();
        return true;
      }
      if (placing) {
        const { layer, faction: id, name } = placing;
        shell.run(() => commands.createPlace({
          name, x: world.x, y: world.y, visible: "all", color: colorOf(id),
          influence: { layer, faction: id, radius: null },
        }));
        return true;
      }
      const found = under(world);
      if (!found) return false;
      shell.select({ type: "place", id: found.seed.id }, { frame: false });
      return true;
    },
    doubleClick: (world) => !!placing || !!measure || !!under(world),
    menu(world) {
      if (!shell.state.edit) return [];
      const found = under(world);
      return found ? [{ label: t("RemoveSeed"), run: () => remove(found.seed.id), first: true }] : [];
    },
    key(event) {
      if ((placing || measure) && ["Escape", "Enter"].includes(event.code)) return stop();
      const isSeed = selected && seeds().some(({ seed }) => seed.id === selected);
      if (shell.state.edit && isSeed && event.code === "Delete") {
        remove(selected);
        return true;
      }
      return false;
    },
    search(text) {
      const used = store.view.factions.filter((f) => zonesOn().some((z) => z.seeds.some((s) => s.influence.faction === f.id)));
      return searchByName(used, text, 5).map((found) => ({
        name: found.name,
        meta: t("Faction"),
        run: () => {
          const owned = seeds().filter(({ seed }) => seed.influence.faction === found.id).map(({ seed }) => seed);
          if (!owned.length) return;
          const xs = owned.map((s) => s.x);
          const ys = owned.map((s) => s.y);
          const [x, y] = [Math.min(...xs) - 200, Math.min(...ys) - 150];
          camera.frame({ x, y, width: Math.max(...xs) - x + 200, height: Math.max(...ys) - y + 150 }, shell.free());
        },
      }));
    },
  };
}
