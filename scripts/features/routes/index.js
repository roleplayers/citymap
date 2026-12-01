/*
 * Routes: lines of any kind over the map. Everyone reads them; the Gamemaster in
 * edit mode draws them and changes their corners.
 */

import * as line from "../../core/geometry/line.js";
import { bounds, count, insertVertex, moveVertex, nearest, translate, vertex } from "../../core/geometry/polygon.js";
import { outline } from "../../core/geometry/shapes.js";
import { searchByName } from "../../core/view.js";
import { mark } from "../../ui/audience.js";
import { button, el } from "../../ui/dom.js";
import { drawRoutes, drawSketch } from "./draw.js";
import { createTypes } from "./types.js";

const REACH = 11; // screen pixels
const MARGIN = 200; // map pixels kept around a framed route

export function routesFeature({ t, store, shell, camera, surface, commands, apply }) {
  let selected = null; // { id, points } — points lead the stored ones while saving
  let corner = null; // index
  let hover = null;
  let sketch = null; // { points, cursor, into, kept }

  const reach = () => REACH / camera.scale;
  const editing = () => shell.state.edit;
  const find = (id) => store.view?.all.routes.find((r) => r.id === id);
  const at = ({ x, y }) =>
    [...(store.view?.routes ?? [])].reverse().find((r) => line.closest(r.points, x, y).distance <= reach()) ?? null;
  const frame = (route) => {
    const box = bounds([route.points]);
    camera.frame(
      { x: box.x - MARGIN, y: box.y - MARGIN, width: box.width + 2 * MARGIN, height: box.height + 2 * MARGIN },
      shell.free());
  };

  function take(id) {
    const route = id && find(id);
    selected = route ? { id, points: [...route.points] } : null;
  }
  const choose = (id) => shell.select({ type: "route", id });

  // A corner sticks to a place, or to a corner of a route or a limit.
  function snap(world, ignore = null) {
    const corners = (points) => Array.from({ length: count(points) }, (_, i) => vertex(points, i));
    const { all } = store.view;
    const candidates = [
      ...store.view.places,
      ...store.view.routes.filter((r) => r.id !== ignore).flatMap((r) => corners(r.points)),
      ...all.areas.flatMap((a) => a.shapes).flatMap((s) => corners(outline(s) ?? [])),
    ];
    const found = nearest(candidates, world.x, world.y, reach()) ?? world;
    return { x: found.x, y: found.y };
  }
  const point = (world, event, ignore) => {
    const p = event.altKey ? world : snap(world, ignore);
    return { x: Math.round(p.x), y: Math.round(p.y) };
  };

  function save(points) {
    selected.points = points;
    shell.redraw();
    const id = selected.id;
    return shell.run(() => commands.setPoints(id, points));
  }

  function removeCorner(index) {
    const next = line.removePoint(selected.points, index);
    if (next === selected.points) return shell.toast(t("TwoCorners"));
    corner = null;
    save(next);
  }

  /* ---- drawing a line --------------------------------------------- */
  const tool = {
    hover(world, event) {
      sketch.cursor = point(world, event, sketch.into);
      shell.redraw();
    },
    click(world, event) {
      const p = point(world, event, sketch.into);
      const last = sketch.points.slice(-2);
      // The second click of a double click adds no corner.
      if (last.length && Math.hypot(last[0] - p.x, last[1] - p.y) <= reach() / 2) return;
      sketch.points.push(p.x, p.y);
      shell.redraw();
    },
    doubleClick: () => finishSketch(),
    key(event) {
      if (event.code === "Enter") finishSketch();
      else if (event.code === "Escape") endSketch();
      else if (event.code === "Backspace") {
        // The corners a route already had stay.
        if (sketch.points.length > sketch.kept) sketch.points.splice(-2);
        shell.redraw();
      } else return false;
      return true;
    },
    cancel() {
      sketch = null;
    },
  };

  /** Draw a new route, or carry one on from its last corner. */
  function startSketch(into = null) {
    shell.useTool(tool);
    const points = into ? [...find(into).points] : [];
    sketch = { points, cursor: null, into, kept: points.length };
    shell.toast(t("RouteSketchHint"));
    shell.redraw();
  }
  function endSketch() {
    sketch = null;
    if (shell.state.tool === tool) shell.useTool(null);
  }
  async function finishSketch() {
    if (!sketch) return;
    if (count(sketch.points) < 2) return shell.toast(t("TwoCorners"));
    const { points, into } = sketch;
    endSketch();
    if (into) {
      take(into);
      return save(points);
    }
    let type = store.view.routeTypes.find((l) => l.on) ?? store.view.routeTypes[0];
    if (!type) {
      // A first route brings its type with it.
      const made = await shell.run(() =>
        commands.editDefinition((d) => types.add(d, { name: t("Routes") })));
      type = made?.definition.layers.find((l) => l.kind === "lines");
      if (!type) return;
    }
    const created = await shell.run(() => commands.createRoute({ name: t("NewRoute"), layer: type.id, points }));
    if (!created) return;
    // The page opens once the new route is in the store.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      shell.select({ type: "route", id: created.id }, { frame: false });
      document.querySelector('#citymap [name="name"]')?.select();
    }));
  }

  const types = createTypes({ t, store, shell, commands, apply });

  return {
    draw(view) {
      drawRoutes(surface, view.routes, { heat: view.heat, hover, selected, edit: editing(), corner, tag: (route) => (shell.canEdit() ? mark(t, route.visible) : "") });
      drawSketch(surface, sketch);
    },
    selected(page, { frame: move = true } = {}) {
      corner = null;
      take(page?.type === "route" ? page.id : null);
      if (selected && move) requestAnimationFrame(() => selected && frame(find(selected.id)));
    },
    changed() {
      if (!selected) return;
      if (!find(selected.id)) return (selected = null);
      take(selected.id);
      if (corner !== null && corner >= count(selected.points)) corner = null;
    },
    closed() {
      selected = hover = sketch = null;
      corner = null;
    },
    mode() {
      if (sketch) endSketch();
      corner = null;
    },

    hover(world) {
      const route = at(world);
      if ((route?.id ?? null) !== hover) {
        hover = route?.id ?? null;
        shell.redraw();
      }
      return route ? [route] : [];
    },

    grab(world, event) {
      if (!editing() || !selected) return [];
      const handle = line.lineHandle(selected.points, world.x, world.y, reach());
      const before = selected.points;
      // With Shift the whole line moves, wherever it is taken.
      if (event.shiftKey && line.closest(before, world.x, world.y).distance <= reach()) {
        const move = (p) => {
          selected.points = translate(before, p.x - world.x, p.y - world.y);
          shell.redraw();
        };
        return [{ move, end: (p, e, dragged) => dragged && save(selected.points), cancel: () => take(selected.id) }];
      }
      if (handle) {
        // Dragging the middle of a stretch makes a new corner there.
        const added = handle.kind === "middle";
        const source = added ? insertVertex(before, handle.index, handle.x, handle.y) : before;
        corner = added ? handle.index + 1 : handle.index;
        shell.redraw();
        const moved = (p, e) => {
          const to = point(p, e, selected.id);
          selected.points = moveVertex(source, corner, to.x, to.y);
          shell.redraw();
        };
        return [{
          move: moved,
          end: (p, e, dragged) => {
            if (dragged) {
              moved(p, e);
              save(selected.points);
            } else if (added) corner = null;
          },
          cancel: () => take(selected.id),
        }];
      }
      return [];
    },

    click(world) {
      const route = at(world);
      if (!route) return false;
      shell.select({ type: "route", id: route.id }, { frame: false });
      return true;
    },
    doubleClick(world) {
      const route = at(world);
      if (!route || editing()) return !!route;
      choose(route.id);
      return true;
    },

    menu(world) {
      if (!editing()) return [];
      const handle = selected && line.lineHandle(selected.points, world.x, world.y, reach());
      return [
        ...(handle?.kind === "vertex" ? [{ label: t("RemoveCorner"), run: () => removeCorner(handle.index), first: true }] : []),
        { label: t("NewRoute"), run: () => startSketch() },
      ];
    },

    key(event) {
      if (editing() && selected && corner !== null && ["Delete", "Backspace"].includes(event.code)) {
        removeCorner(corner);
        return true;
      }
      return false;
    },

    legend: (view) => types.legend(view, () => startSketch()),

    /** Line tools shown on a route's page while the map is edited. */
    tools(page) {
      if (page.type !== "route" || !editing() || selected?.id !== page.id) return [];
      const reversed = () => {
        const { points } = selected;
        return Array.from({ length: count(points) }, (_, i) => vertex(points, count(points) - 1 - i)).flatMap((p) => [p.x, p.y]);
      };
      return el("div", { class: "cm-tools-box" },
        el("p", { class: "cm-note" }, t("RouteHint")),
        el("div", { class: "cm-actions" },
          button(t("Extend"), () => startSketch(selected.id), { class: "cm-primary cm-extend" }),
          button(t("Reverse"), () => save(reversed()), { class: "cm-data cm-reverse" })));
    },

    search(text) {
      return searchByName(store.view.all.routes, text, 10).map((route) => ({
        name: route.name,
        meta: store.view.routeTypes.find((l) => l.id === route.layer)?.name ?? "",
        run: () => choose(route.id),
      }));
    },
  };
}
