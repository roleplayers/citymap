/*
 * The module's own pin glyphs, white shapes drawn on the colour of the pin. Any
 * other picture is drawn as it is.
 */

export const GLYPH_FOLDER = "modules/citymap/icons/";

export const GLYPHS = [
  "star", "drink", "dice", "basket", "cross", "bed", "house", "building",
  "mix", "container", "shield", "book", "gear", "skull", "train", "cargo",
];

export const glyph = (name) => `${GLYPH_FOLDER}${name}.svg`;
export const isGlyph = (src) => !!src?.startsWith(GLYPH_FOLDER);
export const picture = (value) => (typeof value === "string" && value.trim() ? value.trim() : null);
