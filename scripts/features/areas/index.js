/*
 * Limits: reading them on the map and, for the Gamemaster in edit mode, drawing
 * them and changing their corners.
 */

import * as polygon from "../../core/geometry/polygon.js";
import { areaBounds, areaContains, toPolygons } from "../../core/geometry/shapes.js";
import { limitsAt } from "../../core/places.js";
import { searchByName } from "../../core/view.js";
import { mark } from "../../ui/audience.js";
import { button, el } from "../../ui/dom.js";
import { drawAreas, drawSketch } from "./draw.js";
import { handleAt, snap } from "./handles.js";
import { createTypes } from "./types.js";

const REACH = 11; // screen pixels

export function areasFeature({ t, store, shell, camera, surface, commands, apply }) {
  let selected = null; // { id, shapes } — shapes lead the stored ones while saving
  let corner = null; // { shape, index }
  let hover = null;
  let sketch = null; // { points, cursor, into, hole }

  const reach = () => REACH / camera.scale;
  const editing = () => shell.state.edit;
  const areas = () => store.view?.areas ?? [];
  const find = (id) => store.view?.all.areas.find((a) => a.id === id);
  const at = (world) => limitsAt(areas(), world)[0] ?? null;
  const frame = (area) => {
    const box = areaBounds(area.shapes);
    if (box) camera.frame(box, shell.free());
  };

  function take(id) {
    const area = id && find(id);
    selected = area ? { id, shapes: structuredClone(area.shapes) } : null;
  }
  const choose = (id) => shell.select({ type: "limit", id });

  function save(shapes) {
    selected.shapes = shapes;
    shell.redraw();
    if (shapes.some((s) => s.type === "polygon" && polygon.selfIntersects(s.points))) shell.toast(t("EdgesCross"));
    const id = selected.id;
    return shell.run(() => commands.setShapes(id, shapes));
  }
  const withPoints = (shapes, s, points) => shapes.map((shape, i) => (i === s ? { ...shape, points } : shape));

  function removeCorner({ shape, index }) {
    const points = selected.shapes[shape].points;
    const next = polygon.removeVertex(points, index);
    if (next === points) return shell.toast(t("ThreeCorners"));
    corner = null;
    save(withPoints(selected.shapes, shape, next));
  }

  /* ---- drawing a new outline -------------------------------------- */
  const tool = {
    hover(world, event) {
      sketch.cursor = sketchPoint(world, event);
      shell.redraw();
    },
    click(world, event) {
      const first = sketch.points.length >= 6 ? polygon.vertex(sketch.points, 0) : null;
      if (first && Math.hypot(first.x - world.x, first.y - world.y) <= reach()) return finishSketch();
      const p = sketchPoint(world, event);
      sketch.points.push(p.x, p.y);
      shell.redraw();
    },
    doubleClick() {},
    key(event) {
      if (event.code === "Enter") finishSketch();
      else if (event.code === "Escape") endSketch();
      else if (event.code === "Backspace") {
        sketch.points.splice(-2);
        shell.redraw();
      } else return false;
      return true;
    },
    cancel() {
      sketch = null;
    },
  };
  function startSketch(into = null, hole = false) {
    shell.useTool(tool);
    sketch = { points: [], cursor: null, into, hole };
    shell.toast(t("SketchHint"));
    shell.redraw();
  }
  function endSketch() {
    sketch = null;
    if (shell.state.tool === tool) shell.useTool(null);
  }
  async function finishSketch() {
    if (polygon.count(sketch.points) < 3) return shell.toast(t("ThreeCorners"));
    const { points, into, hole } = sketch;
    const shape = { type: "polygon", points, hole };
    endSketch();
    if (into) {
      take(into);
      return save([...selected.shapes, shape]);
    }
    const type = store.view.layers.find((l) => l.on) ?? store.view.layers[0];
    if (!type) return shell.toast(t("NoType"));
    const created = await shell.run(() =>
      commands.createArea({ name: t("NewLimit"), color: type.color, layer: type.id, shapes: [shape] }));
    if (!created) return;
    // The page opens once the new region is in the store.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      // The view stays where the outline was drawn.
      shell.select({ type: "limit", id: created.id }, { frame: false });
      document.querySelector('#citymap [name="name"]')?.select();
    }));
  }
  function sketchPoint(world, event) {
    const p = event.altKey ? world : snap(areas(), null, world.x, world.y, reach());
    return { x: Math.round(p.x), y: Math.round(p.y) };
  }

  const types = createTypes({ t, store, shell, commands, apply });

  return {
    draw(view) {
      drawAreas(surface, view.areas, { heat: view.heat, shaded: view.filters.shaded, hover, selected, edit: editing(), vertexIndex: corner, tag: (area) => (shell.canEdit() ? mark(t, area.visible) : "") });
      drawSketch(surface, sketch);
    },
    selected(route, { frame: move = true } = {}) {
      corner = null;
      take(route?.type === "limit" ? route.id : null);
      if (selected && move) requestAnimationFrame(() => selected && frame(find(selected.id)));
    },
    changed() {
      if (!selected) return;
      if (!find(selected.id)) return (selected = null);
      take(selected.id);
      const points = corner && selected.shapes[corner.shape]?.points;
      if (corner && !(points && corner.index < polygon.count(points))) corner = null;
    },
    closed() {
      selected = corner = hover = sketch = null;
    },
    mode() {
      if (sketch) endSketch();
      corner = null;
    },

    hover(world) {
      const area = at(world);
      if ((area?.id ?? null) !== hover) {
        hover = area?.id ?? null;
        shell.redraw();
      }
      return area ? [area] : [];
    },

    grab(world, event) {
      if (!editing() || !selected) return [];
      const handle = handleAt(selected.shapes, world.x, world.y, reach());
      if (handle) {
        const before = selected.shapes;
        const { shape, index } = handle;
        // Dragging the middle of an edge makes a new corner there.
        const added = handle.kind === "middle";
        const source = added
          ? polygon.insertVertex(before[shape].points, index, handle.x, handle.y)
          : before[shape].points;
        corner = { shape, index: added ? index + 1 : index };
        shell.redraw();
        const moved = (p, e) => {
          const to = e.altKey ? p : snap(areas(), selected.id, p.x, p.y, reach());
          selected.shapes = withPoints(before, shape, polygon.moveVertex(source, corner.index, to.x, to.y));
          shell.redraw();
        };
        return [{
          move: moved,
          end: (p, e, dragged) => {
            if (dragged) {
              moved(p, e);
              save(selected.shapes);
            } else if (added) corner = null;
          },
          cancel: () => take(selected.id),
        }];
      }
      if (event.shiftKey && areaContains(selected.shapes, world.x, world.y)) {
        const before = toPolygons(selected.shapes);
        const move = (p) => {
          selected.shapes = before.map((s) =>
            s.type === "polygon" ? { ...s, points: polygon.translate(s.points, p.x - world.x, p.y - world.y) } : s);
          shell.redraw();
        };
        return [{ move, end: (p, e, dragged) => dragged && save(selected.shapes), cancel: () => take(selected.id) }];
      }
      return [];
    },

    click(world) {
      const area = at(world);
      if (!area) return false;
      shell.select({ type: "limit", id: area.id }, { frame: false });
      return true;
    },
    doubleClick(world) {
      const area = at(world);
      if (!area || editing()) return !!area;
      choose(area.id);
      return true;
    },

    menu(world) {
      if (!editing()) return [];
      const handle = selected && handleAt(selected.shapes, world.x, world.y, reach());
      if (handle?.kind === "vertex") return [{ label: t("RemoveCorner"), run: () => removeCorner(handle), first: true }];
      return [{ label: t("NewLimit"), run: () => startSketch() }];
    },

    key(event) {
      if (editing() && selected && corner && ["Delete", "Backspace"].includes(event.code)) {
        removeCorner(corner);
        return true;
      }
      return false;
    },

    legend: (view) => types(view, () => startSketch()),

    /** Shape tools shown on a limit's page while the map is edited. */
    tools(route) {
      if (route.type !== "limit" || !editing() || selected?.id !== route.id) return [];
      const convertible = selected.shapes.some((s) => ["rectangle", "ellipse", "circle"].includes(s.type));
      return el("div", { class: "cm-tools-box" },
        el("p", { class: "cm-note" }, convertible ? t("ConvertHint") : t("EditHint")),
        el("div", { class: "cm-actions" },
          convertible ? button(t("Convert"), () => save(toPolygons(selected.shapes)), { class: "cm-primary" }) : null,
          button(t("AddPart"), () => startSketch(selected.id, false)),
          button(t("CutHole"), () => startSketch(selected.id, true), { class: "cm-data" })));
    },

    search(text) {
      return searchByName(store.view.all.areas, text, 10).map((area) => ({
        name: area.name,
        meta: store.view.layers.find((l) => l.id === area.layer)?.name ?? "",
        run: () => choose(area.id),
      }));
    },
  };
}
