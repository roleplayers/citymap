/*
 * Every write of the module. Each command that changes a map returns a function
 * that takes the change back.
 */

import { addLayer, createDefinition, readDefinition } from "../core/definition.js";
import { ID } from "./settings.js";

const scene = () => canvas.scene;
const region = (id) => {
  const found = scene().regions.get(id);
  if (!found) throw new Error(`No area ${id} on this scene`);
  return found;
};

const regionData = ({ name, color, layer, visible = "all", shapes }) => ({
  name,
  color,
  shapes,
  // The module draws areas itself; the core shows them on the Regions layer only.
  visibility: CONST.REGION_VISIBILITY.LAYER,
  flags: { [ID]: { layer, visible } },
});

export function createCommands() {
  return {
    async initMap() {
      await scene().setFlag(ID, "definition", createDefinition());
    },

    async createArea(area) {
      const [created] = await scene().createEmbeddedDocuments("Region", [regionData(area)]);
      return { id: created.id, undo: () => region(created.id).delete() };
    },

    async setShapes(id, shapes) {
      const before = region(id).toObject().shapes;
      await region(id).update({ shapes });
      return () => region(id).update({ shapes: before });
    },

    async updateArea(id, changes) {
      const document = region(id);
      const before = {
        name: document.name,
        color: document.color.css,
        [`flags.${ID}.layer`]: document.flags[ID].layer,
        [`flags.${ID}.visible`]: document.flags[ID].visible ?? "all",
      };
      const { layer, visible, ...rest } = changes;
      const update = { ...rest };
      if (layer) update[`flags.${ID}.layer`] = layer;
      if (visible) update[`flags.${ID}.visible`] = visible;
      await document.update(update);
      return () => region(id).update(before);
    },

    async deleteArea(id) {
      const data = region(id).toObject();
      await region(id).delete();
      return () => scene().createEmbeddedDocuments("Region", [data], { keepId: true });
    },

    async addLayer(name, color) {
      const { definition } = readDefinition(scene().getFlag(ID, "definition"));
      const next = addLayer(definition, name, color);
      await scene().setFlag(ID, "definition", next.definition);
      return next.layer;
    },
  };
}
