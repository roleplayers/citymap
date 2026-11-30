/*
 * Areas: reading them on the map and, for the Gamemaster in edit mode, drawing
 * them and changing their corners.
 */

import * as polygon from "../../core/geometry/polygon.js";
import { areaBounds, areaContains, toPolygons } from "../../core/geometry/shapes.js";
import { searchAreas } from "../../core/view.js";
import { button, el } from "../../ui/dom.js";
import { drawAreas, drawSketch } from "./draw.js";
import { handleAt, snap } from "./handles.js";
import { areaPanel } from "./panel.js";

const REACH = 11; // screen pixels

export function areasFeature({ t, store, shell, camera, surface, commands }) {
  let selected = null; // { id, shapes } — shapes lead the stored ones while saving
  let corner = null; // { shape, index }
  let hover = null;
  let sketch = null; // { points, cursor, into, hole }

  const reach = () => REACH / camera.scale;
  const editing = () => shell.state.edit;
  const areas = () => store.view?.areas ?? [];
  const find = (id) => store.snapshot?.areas.find((a) => a.id === id);

  // The smallest area under a point lies on top.
  const at = ({ x, y }) =>
    areas()
      .filter((a) => areaContains(a.shapes, x, y))
      .map((a) => ({ a, box: areaBounds(a.shapes) }))
      .sort((p, q) => p.box.width * p.box.height - q.box.width * q.box.height)[0]?.a ?? null;

  function showPanel() {
    const area = selected && find(selected.id);
    if (!area) return shell.panel(null);
    shell.panel(areaPanel(area, { t, layers: store.view.layers, editing: editing(), actions }));
  }
  function select(id) {
    const area = id && find(id);
    selected = area ? { id, shapes: structuredClone(area.shapes) } : null;
    corner = null;
    showPanel();
    shell.redraw();
  }
  const frame = (area) => {
    const box = areaBounds(area.shapes);
    if (box) camera.frame(box, shell.free());
  };

  // A write that can be taken back; a failure puts the stored shapes back.
  async function run(command) {
    try {
      const undo = await command();
      if (typeof undo === "function") shell.history.push(undo);
      return true;
    } catch (error) {
      console.error("citymap |", error);
      shell.toast(t("SaveFailed"));
      if (selected) select(selected.id);
      return false;
    }
  }
  function save(shapes) {
    selected.shapes = shapes;
    shell.redraw();
    if (shapes.some((s) => s.type === "polygon" && polygon.selfIntersects(s.points))) shell.toast(t("EdgesCross"));
    const id = selected.id;
    return run(() => commands.setShapes(id, shapes));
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
  function startSketch(into = null, hole = false) {
    sketch = { points: [], cursor: null, into, hole };
    shell.cursor("crosshair");
    shell.toast(t("SketchHint"));
    shell.redraw();
  }
  function endSketch() {
    sketch = null;
    shell.cursor(null);
    shell.redraw();
  }
  async function finishSketch() {
    if (polygon.count(sketch.points) < 3) return shell.toast(t("ThreeCorners"));
    const { points, into, hole } = sketch;
    const shape = { type: "polygon", points, hole };
    endSketch();
    if (into) {
      select(into);
      return save([...selected.shapes, shape]);
    }
    const layer = store.view.layers.find((l) => l.kind === "areas" && l.on) ?? store.view.layers[0];
    if (!layer) return shell.toast(t("NoLayer"));
    await run(async () => {
      const created = await commands.createArea({
        name: t("NewAreaName"), color: layer.color, layer: layer.id, shapes: [shape],
      });
      // The panel opens once the new region is in the store.
      requestAnimationFrame(() => requestAnimationFrame(() => {
        select(created.id);
        document.querySelector('#citymap [name="name"]')?.select();
      }));
      return created.undo;
    });
  }
  function sketchPoint(world, event) {
    const p = event.altKey ? world : snap(areas(), null, world.x, world.y, reach());
    return { x: Math.round(p.x), y: Math.round(p.y) };
  }

  const actions = {
    close: () => select(null),
    frame: () => frame(find(selected.id)),
    update: (changes) => {
      const id = selected.id;
      run(() => commands.updateArea(id, changes));
    },
    convert: () => save(toPolygons(selected.shapes)),
    sketch: (hole) => startSketch(selected.id, hole),
    remove: async () => {
      const id = selected.id;
      select(null);
      if (await run(() => commands.deleteArea(id))) shell.toast(t("Deleted"), t("Undo"), () => shell.history.undo());
    },
  };

  return {
    draw() {
      drawAreas(surface, areas(), { hover, selected, edit: editing(), vertexIndex: corner, gmTag: t("GmOnly") });
      drawSketch(surface, sketch);
    },
    changed() {
      if (!selected) return;
      if (!areas().some((a) => a.id === selected.id)) return select(null);
      keepSelection(selected.id);
    },
    closed() {
      selected = corner = hover = sketch = null;
    },
    mode() {
      if (sketch) endSketch();
      corner = null;
      showPanel();
    },

    hover(world, event) {
      if (sketch) {
        sketch.cursor = sketchPoint(world, event);
        shell.redraw();
        return [];
      }
      const area = at(world);
      if ((area?.id ?? null) !== hover) {
        hover = area?.id ?? null;
        shell.redraw();
      }
      return area ? [area] : [];
    },

    grab(world, event) {
      if (!editing() || sketch || !selected) return [];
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
          cancel: () => select(selected.id),
        }];
      }
      if (event.shiftKey && areaContains(selected.shapes, world.x, world.y)) {
        const before = toPolygons(selected.shapes);
        const move = (p) => {
          selected.shapes = before.map((s) =>
            s.type === "polygon" ? { ...s, points: polygon.translate(s.points, p.x - world.x, p.y - world.y) } : s);
          shell.redraw();
        };
        return [{ move, end: (p, e, dragged) => dragged && save(selected.shapes), cancel: () => select(selected.id) }];
      }
      return [];
    },

    click(world, event) {
      if (sketch) {
        const first = sketch.points.length >= 6 ? polygon.vertex(sketch.points, 0) : null;
        if (first && Math.hypot(first.x - world.x, first.y - world.y) <= reach()) finishSketch();
        else {
          const p = sketchPoint(world, event);
          sketch.points.push(p.x, p.y);
          shell.redraw();
        }
        return true;
      }
      const area = at(world);
      select(area?.id ?? null);
      return !!area;
    },
    doubleClick(world) {
      if (sketch) return true;
      const area = at(world);
      if (!area || editing()) return !!area;
      select(area.id);
      frame(area);
      return true;
    },

    menu(world) {
      if (!editing()) return [];
      const handle = selected && handleAt(selected.shapes, world.x, world.y, reach());
      if (handle?.kind === "vertex") return [{ label: t("RemoveCorner"), run: () => removeCorner(handle) }];
      return [{ label: t("NewArea"), run: () => startSketch() }];
    },

    key(event) {
      if (sketch) {
        if (event.code === "Enter") finishSketch();
        else if (event.code === "Escape") endSketch();
        else if (event.code === "Backspace") {
          sketch.points.splice(-2);
          shell.redraw();
        } else return false;
        return true;
      }
      if (editing() && selected && corner && ["Delete", "Backspace"].includes(event.code)) {
        removeCorner(corner);
        return true;
      }
      return false;
    },
    back() {
      if (!selected) return false;
      select(null);
      return true;
    },

    legend() {
      return [el("div", { class: "cm-actions" }, button(t("NewArea"), () => startSketch(), { class: "cm-primary cm-new-area" }))];
    },

    search(text) {
      return searchAreas(store.view.layers.length ? areas() : [], text).map((area) => ({
        name: area.name,
        meta: store.view.layers.find((l) => l.id === area.layer)?.name ?? "",
        run: () => {
          select(area.id);
          frame(area);
        },
      }));
    },
  };

  // After a change from anywhere: take the stored shapes and keep the selection.
  function keepSelection(id) {
    selected = { id, shapes: structuredClone(find(id).shapes) };
    const points = corner && selected.shapes[corner.shape]?.points;
    if (corner && !(points && corner.index < polygon.count(points))) corner = null;
    // A field being typed in is not replaced under the user.
    if (!document.activeElement?.closest?.("#citymap .cm-side")) showPanel();
  }
}
