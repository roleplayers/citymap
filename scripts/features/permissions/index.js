/* What the map lets players do, set by the Gamemaster in edit mode. */

import { PERMISSIONS } from "../../core/audience.js";
import { usual } from "../../ui/audience.js";
import { button, el } from "../../ui/dom.js";
import { form } from "../../ui/form.js";

export function permissionsFeature({ t, store, shell, commands }) {
  function edit() {
    const { permissions } = store.snapshot.definition;
    shell.select(null);
    shell.panel(form({
      t,
      kicker: t("Permissions"),
      title: t("PlayersMay"),
      labels: { save: t("Save"), close: t("Close") },
      fields: PERMISSIONS.map((name) => ({
        name, label: t(`Permission.${name}`), type: "audience", value: permissions[name], players: store.view.players, choices: usual(t),
      })),
      cancel: () => shell.panel(null),
      save: async (values) => {
        shell.panel(null);
        await shell.run(() => commands.editDefinition((d) => ({ ...d, permissions: values })));
      },
    }));
  }

  return {
    legend() {
      if (!shell.state.edit) return [];
      return {
        order: 50,
        title: t("Permissions"),
        nodes: [el("div", { class: "cm-actions" }, button(t("PlayersMay"), edit, { class: "cm-data cm-permissions" }))],
      };
    },
  };
}
