/* Territory, contested ground and seeds on the map surface. */

import { borders, flat, hatch } from "../../core/geometry/influence.js";

const hex = (color) => Number.parseInt(color.slice(1, 7), 16);
const DARK = 0x0a0a0f;
const SIGNAL = 0xfcee0a;

export function drawTerritory(g, surface, { zone, seeds, cells, contested }, colorOf, shown, faded) {
  const px = surface.pixels;
  const alpha = (faded ? 0.18 : 0.3) * zone.opacity;
  cells.forEach((cell, i) => {
    const { faction } = seeds[i];
    if (!cell.length || !shown(faction)) return;
    const color = hex(colorOf(faction));
    g.lineStyle(0);
    g.beginFill(color, alpha);
    g.drawPolygon(flat(cell));
    g.endFill();
    // Only the sides facing another faction or open ground are drawn.
    g.lineStyle(px(2), color, zone.opacity);
    for (const { from, to } of borders(cell, seeds, faction)) {
      g.moveTo(from.x, from.y);
      g.lineTo(to.x, to.y);
    }
  });
  for (const { polygon, a, b } of contested) {
    const pair = [seeds[a].faction, seeds[b].faction];
    if (!pair.every(shown)) continue;
    // Strokes alternate between the two colours, in step across neighbours.
    hatch(polygon, px(11)).forEach(([x1, y1, x2, y2]) => {
      g.lineStyle(px(2.5), hex(colorOf(pair[Math.abs(Math.round((x1 + y1) / px(11))) % 2])), 0.85 * zone.opacity);
      g.moveTo(x1, y1);
      g.lineTo(x2, y2);
    });
  }
  g.lineStyle(0);
}

export function drawSeed(g, surface, seed, { color, chosen, strong, radius }) {
  const px = surface.pixels;
  if (radius && (chosen || strong)) {
    g.lineStyle(px(1.5), 0xffffff, 0.7);
    g.drawCircle(seed.x, seed.y, radius);
  }
  g.lineStyle(px(chosen ? 3 : 2), chosen ? SIGNAL : DARK, 1);
  g.beginFill(hex(color), 1);
  g.drawCircle(seed.x, seed.y, px(strong || chosen ? 10 : 7));
  g.endFill();
  g.lineStyle(px(1.5), 0xffffff, seed.visible === "gm" ? 0.9 : 0.5);
  g.drawCircle(seed.x, seed.y, px(seed.visible === "gm" ? 13 : 4));
  g.lineStyle(0);
}

/** The line being measured while the scale is calibrated. */
export function drawMeasure(g, surface, from, to) {
  const px = surface.pixels;
  g.lineStyle(px(3), SIGNAL, 1);
  if (to) {
    g.moveTo(from.x, from.y);
    g.lineTo(to.x, to.y);
    g.drawCircle(to.x, to.y, px(6));
  }
  g.drawCircle(from.x, from.y, px(6));
  g.lineStyle(0);
}
