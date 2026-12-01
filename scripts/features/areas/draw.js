/* Limits on the map surface, coloured by type or by the heatmap in use. */

import { count, midpoint, vertex } from "../../core/geometry/polygon.js";
import { labelPoint, outline } from "../../core/geometry/shapes.js";
import { heatColor } from "../../core/heat.js";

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

export function drawAreas(surface, areas, { heat, shaded, hover, selected, edit, vertexIndex, tag }) {
  const g = surface.graphics("areas", 0);
  const labels = surface.labels("area-names", 5);
  const px = surface.pixels;
  for (const area of areas) {
    const isSelected = area.id === selected?.id;
    const isHover = area.id === hover;
    const shapes = isSelected ? selected.shapes : area.shapes;
    const value = heat ? area.reading ?? null : null;
    const color = hex(value === null ? area.color : heatColor(heat, value));
    const strong = isSelected || isHover;
    // Under a heatmap, a limit without a value steps back.
    // Under a shaded heatmap the shading speaks, and limits keep their outline.
    const base = !heat ? 0.14 : shaded ? 0 : value === null ? 0.04 : 0.6;
    g.lineStyle(px(strong ? 4 : 2), isSelected ? SIGNAL : color, strong ? 1 : area.opacity * (heat && value === null ? 0.4 : 1));
    fill(g, shapes, color, Math.min(0.75, base + (strong ? 0.12 : 0)) * area.opacity);
    const at = labelPoint(shapes);
    const named = strong || (area.labels !== false && canvas.stage.scale.x > 0.12);
    if (at && named) {
      const name = [area.name.toUpperCase(), tag(area)].filter(Boolean).join(" ");
      surface.label(labels, name, at.x, at.y, { size: 13, color: isSelected ? "#fcee0a" : "#ffffff", font: "CM Tektur" });
    }
    // The name keeps its place: a value shows under it, and only for the limit
    // being looked at.
    if (at && strong && value !== null) {
      surface.label(labels, String(value), at.x, at.y + px(20), { size: 13, color: heatColor(heat, value), font: "CM Tektur" });
    }
  }
  g.lineStyle(0);

  const handles = surface.graphics("area-handles", 40);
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
  const g = surface.graphics("area-sketch", 45);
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
