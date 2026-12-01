/* Routes on the map surface, coloured by their own colour or by the heatmap. */

import { dashes, length, pointAt, segments } from "../../core/geometry/line.js";
import { count, vertex } from "../../core/geometry/polygon.js";
import { heatColor } from "../../core/heat.js";

const hex = (color) => Number.parseInt(color.slice(1, 7), 16);
const SIGNAL = 0xfcee0a;
const DANGER = 0xff2a6d;
const DARK = 0x0a0a0f;

function trace(g, points) {
  g.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) g.lineTo(points[i], points[i + 1]);
}

export function drawRoutes(surface, routes, { heat, hover, selected, edit, corner, gmTag }) {
  const g = surface.graphics("routes", 4);
  const labels = surface.labels("route-names", 26);
  const px = surface.pixels;
  const round = { cap: PIXI.LINE_CAP.ROUND, join: PIXI.LINE_JOIN.ROUND };
  const stroke = (width, color, alpha) => g.lineStyle({ width: px(width), color, alpha, ...round });
  for (const route of routes) {
    const isSelected = route.id === selected?.id;
    const strong = isSelected || route.id === hover;
    const points = isSelected ? selected.points : route.points;
    const value = heat ? route.reading ?? null : null;
    const color = hex(value === null ? route.color : heatColor(heat, value));
    // Under a heatmap, a route without a value steps back.
    const alpha = route.opacity * (heat && value === null && !strong ? 0.35 : 1);
    if (strong) {
      stroke(12, isSelected ? SIGNAL : 0xffffff, 1);
      trace(g, points);
    }
    // A dark edge keeps the line readable over any art, and apart from the
    // outline of the one being looked at.
    stroke(strong ? 8.5 : 7, DARK, strong ? 1 : 0.85 * alpha);
    trace(g, points);
    stroke(strong ? 4.5 : 3.5, color, alpha);
    for (const part of route.dashed ? dashes(points, px(12), px(9)) : [points]) trace(g, part);
    if (strong) {
      const at = pointAt(points, length(points) / 2);
      const name = `${route.name.toUpperCase()}${route.visible === "gm" ? ` ${gmTag}` : ""}`;
      surface.label(labels, name, at.x, at.y - px(18), { size: 12, color: isSelected ? "#fcee0a" : "#ffffff", font: "CM Tektur" });
      if (value !== null) {
        surface.label(labels, String(value), at.x, at.y + px(18), { size: 13, color: heatColor(heat, value), font: "CM Tektur" });
      }
    }
  }
  g.lineStyle(0);

  const handles = surface.graphics("route-handles", 41);
  if (!edit || !selected) return;
  const { points } = selected;
  for (const [a, b] of segments(points)) {
    handles.lineStyle(px(1.5), DARK, 1);
    handles.beginFill(0xffffff, 0.8);
    handles.drawCircle((a.x + b.x) / 2, (a.y + b.y) / 2, px(4));
    handles.endFill();
  }
  for (let i = 0; i < count(points); i += 1) {
    const { x, y } = vertex(points, i);
    const half = px(corner === i ? 7 : 5.5);
    handles.lineStyle(px(2), DARK, 1);
    handles.beginFill(corner === i ? DANGER : SIGNAL, 1);
    handles.drawRect(x - half, y - half, half * 2, half * 2);
    handles.endFill();
  }
}

/** The line being drawn: corners placed so far and the stretch to the pointer. */
export function drawSketch(surface, sketch) {
  const g = surface.graphics("route-sketch", 46);
  if (!sketch) return;
  const px = surface.pixels;
  const points = sketch.cursor ? [...sketch.points, sketch.cursor.x, sketch.cursor.y] : sketch.points;
  if (points.length >= 4) {
    g.lineStyle(px(3), SIGNAL, 1);
    trace(g, points);
  }
  for (let i = 0; i < sketch.points.length; i += 2) {
    const half = px(5);
    g.lineStyle(px(2), DARK, 1);
    g.beginFill(SIGNAL, 1);
    g.drawRect(sketch.points[i] - half, sketch.points[i + 1] - half, half * 2, half * 2);
    g.endFill();
  }
}
