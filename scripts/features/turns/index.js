/*
 * Turns in the legend: saving the map as it stands, looking at how it stood, and
 * playing the turns one after another.
 */

import { captureTurn } from "../../core/turns.js";
import { mark } from "../../ui/audience.js";
import { button, el } from "../../ui/dom.js";
import { form } from "../../ui/form.js";
import { addButton, legendRow } from "../../ui/legend.js";

const PACE = 1800; // how long each turn shows while playing, in milliseconds

export function turnsFeature({ t, store, shell, commands, documents }) {
  let timer = null;

  const shown = () => store.view?.turn?.id ?? null;
  // Looking at a turn is not a choice to keep: the map opens on the present.
  const look = (id) => store.setFilters({ ...store.filters, turn: id });

  function stop() {
    if (!timer) return;
    clearInterval(timer);
    timer = null;
  }
  function show(id) {
    stop();
    if (id && shell.state.edit) shell.setEdit(false);
    look(id);
  }
  /** Every turn from the first, ending on the present. */
  function play() {
    if (timer) {
      stop();
      return store.refresh();
    }
    const steps = [...store.view.turns.map((turn) => turn.id), null];
    if (shell.state.edit) shell.setEdit(false);
    let at = 0;
    timer = setInterval(() => {
      at += 1;
      look(steps[at]);
      if (at >= steps.length - 1) {
        stop();
        store.refresh();
      }
    }, PACE);
    look(steps[0]);
  }

  async function restore(turn) {
    if (!(await documents.confirm(t("RestoreTurn"), t("RestoreBody", { name: turn.name })))) return;
    shell.panel(null);
    show(null);
    if (await shell.run(() => commands.restoreTurn(turn.id))) {
      shell.toast(t("Restored", { name: turn.name }), t("Undo"), () => shell.history.undo());
    }
  }

  function edit(turn) {
    const next = Math.max(0, ...store.snapshot.turns.map((item) => item.order)) + 1;
    shell.select(null);
    shell.panel(form({
      t,
      extra: turn
        ? el("div", { class: "cm-actions" },
            button(t("RestoreTurn"), () => restore(turn), { class: "cm-data cm-restore" }))
        : null,
      kicker: t("Turn"),
      title: turn ? turn.name : t("SaveTurn"),
      labels: { save: t("Save"), remove: t("Delete"), close: t("Close") },
      fields: [
        { name: "name", label: t("Name"), value: turn?.name ?? t("TurnName", { number: next }), required: true, maxLength: 60 },
        { name: "visible", label: t("VisibleTo"), type: "audience", value: turn?.visible ?? "gm", players: store.view.players },
      ],
      cancel: () => shell.panel(null),
      remove: turn && (async () => {
        shell.panel(null);
        if (await shell.run(() => commands.removeTurn(turn.id))) shell.toast(t("Deleted"), t("Undo"), () => shell.history.undo());
      }),
      save: async ({ name, visible }) => {
        if (!name) return;
        shell.panel(null);
        await shell.run(() => turn
          ? commands.updateTurn(turn.id, { name, visible })
          : commands.saveTurn(captureTurn(store.snapshot, { name, visible, order: next })));
        if (!turn) shell.toast(t("TurnSaved", { name }));
      },
    }));
  }

  return {
    legend(view) {
      const editing = shell.state.edit;
      if (!view.turns.length && !editing) return [];
      const current = view.turn?.id ?? null;
      const row = (turn) =>
        el("div", { class: "cm-line" },
          legendRow({
            name: turn.name,
            color: "#00f0ff",
            on: current === turn.id,
            extra: shell.canEdit() ? mark(t, turn.visible) : "",
            data: { "data-turn": turn.id },
            onclick: () => show(current === turn.id ? null : turn.id),
          }),
          editing ? button("✎", () => edit(turn), { class: "cm-icon", title: t("EditTurn"), "data-edit-turn": turn.id }) : null);
      return {
        order: 18,
        title: t("Turns"),
        add: editing ? addButton(t("SaveTurn"), () => edit(null), "cm-new-turn") : null,
        nodes: view.turns.length
          ? [
              el("div", { class: "cm-layer" },
                view.turns.map(row),
                el("div", { class: "cm-line" }, legendRow({
                  name: t("Now"), color: "#fcee0a", on: current === null,
                  data: { "data-turn": "now" }, onclick: () => show(null),
                }))),
              el("div", { class: "cm-actions" },
                button(timer ? t("Stop") : t("Play"), play, { class: "cm-data cm-play" })),
            ]
          : [el("p", { class: "cm-note" }, t("NoTurns"))],
      };
    },

    /** A band over the map while it shows another time. */
    draw(view) {
      const root = shell.markers();
      if (!root) return;
      let band = root.querySelector(".cm-band");
      if (!view.turn) return band?.remove();
      if (!band) root.append((band = el("div", { class: "cm-panel cm-band", role: "status" })));
      if (band.dataset.turn === view.turn.id) return;
      band.dataset.turn = view.turn.id;
      band.replaceChildren(
        el("span", {}, t("Viewing", { name: view.turn.name })),
        button(t("BackToNow"), () => show(null), { class: "cm-primary cm-now" }));
    },
    mode(on) {
      // Editing is of the present only.
      if (on && shown()) show(null);
    },
    closed() {
      stop();
      if (store.filters.turn) look(null);
    },
  };
}
