/* Areas on the map surface, and the handles of the one being edited. */

import { midpoint, vertex, count } from "../../core/geometry/polygon.js";
import { labelPoint, outline } from "../../core/geometry/shapes.js";

const hex = (color) => Number.parseInt(color.slice(1, 7), 16);
const SIGNAL = 0xfcee0a;
const DANGER = 0xff2a6d;
const DARK = 0x0a0a0f;

function fill(g, shapes, color, alpha) {
  let open = false;
  for (const shape of shapes) {
    const points = outline(shape);
    if (!points) continue;
    if (shape.hole) {
      if (!open) continue;
      g.beginHole();
      g.drawPolygon(points);
      g.endHole();
    } else {
      if (open) g.endFill();
      g.beginFill(color, alpha);
      g.drawPolygon(points);
      open = true;
    }
  }
  if (open) g.endFill();
}

export function drawAreas(surface, areas, { hover, selected, edit, vertexIndex, gmTag }) {
  const g = surface.graphics("areas");
  const labels = surface.labels("area-names");
  const px = surface.pixels;
  for (const area of areas) {
    const isSelected = area.id === selected?.id;
    const isHover = area.id === hover;
    const shapes = isSelected ? selected.shapes : area.shapes;
    const color = hex(area.color);
    const strong = isSelected || isHover;
    g.lineStyle(px(strong ? 4 : 2), isSelected ? SIGNAL : color, strong ? 1 : area.opacity);
    fill(g, shapes, color, (strong ? 0.28 : 0.14) * area.opacity);
    const at = labelPoint(shapes);
    if (at && (strong || (area.labels !== false && canvas.stage.scale.x > 0.12))) {
      surface.label(labels, `${area.name.toUpperCase()}${area.visible === "gm" ? ` ${gmTag}` : ""}`, at.x, at.y, {
        size: 13,
        color: isSelected ? "#fcee0a" : "#ffffff",
        font: "CM Tektur",
      });
    }
  }
  g.lineStyle(0);

  const handles = surface.graphics("area-handles");
  if (!edit || !selected) return;
  selected.shapes.forEach((shape, s) => {
    if (shape.type !== "polygon") return;
    for (let i = 0; i < count(shape.points); i += 1) {
      const mid = midpoint(shape.points, i);
      handles.lineStyle(px(1.5), DARK, 1);
      handles.beginFill(0xffffff, 0.8);
      handles.drawCircle(mid.x, mid.y, px(4));
      handles.endFill();
    }
    for (let i = 0; i < count(shape.points); i += 1) {
      const { x, y } = vertex(shape.points, i);
      const active = vertexIndex?.shape === s && vertexIndex.index === i;
      const half = px(active ? 7 : 5.5);
      handles.lineStyle(px(2), DARK, 1);
      handles.beginFill(active ? DANGER : shape.hole ? 0x00f0ff : SIGNAL, 1);
      handles.drawRect(x - half, y - half, half * 2, half * 2);
      handles.endFill();
    }
  });
}

/** The outline being drawn: corners placed so far and the edge to the pointer. */
export function drawSketch(surface, sketch) {
  const g = surface.graphics("area-sketch");
  if (!sketch) return;
  const px = surface.pixels;
  const points = sketch.cursor ? [...sketch.points, sketch.cursor.x, sketch.cursor.y] : sketch.points;
  if (points.length >= 4) {
    g.lineStyle(px(3), SIGNAL, 1);
    g.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) g.lineTo(points[i], points[i + 1]);
  }
  for (let i = 0; i < sketch.points.length; i += 2) {
    const half = px(i ? 5 : 8);
    g.lineStyle(px(2), DARK, 1);
    g.beginFill(i ? SIGNAL : 0xffffff, 1);
    g.drawRect(sketch.points[i] - half, sketch.points[i + 1] - half, half * 2, half * 2);
    g.endFill();
  }
}
