/*
 * The choice of who may: a list of answers, one of them "chosen players", which
 * opens a box per player.
 */

import { el } from "./dom.js";

const CHOSEN = "chosen";

/** The usual answers: everyone, the Gamemaster, or chosen players. */
export const usual = (t) => [["all", t("Everyone")], ["gm", t("GmOnlyChoice")], [CHOSEN, t("ChosenPlayers")]];

/** The mark the Gamemaster sees on what some players do not. */
export function mark(t, visible) {
  if (visible === "gm" || visible?.length === 0) return t("GmOnly");
  return Array.isArray(visible) ? t("SomeOnly") : "";
}

/**
 * @param {object} options
 * @param {string} options.name - Names the list, and the boxes after it
 * @param {string|string[]|null} options.value - An answer, or the chosen ids
 * @param {{id: string, name: string}[]} options.players
 * @param {[string, string][]} [options.choices]
 * @param {(value) => void} [options.change]
 * @returns {HTMLElement} With `read()`, the value chosen
 */
export function audienceField({ t, name, value, players, choices = usual(t), change = () => {} }) {
  let current = value ?? choices[0][0];
  const root = el("div", { class: "cm-audience", "data-audience": name });
  const set = (next) => {
    current = next;
    render();
    change(next);
  };
  function render() {
    const chosen = Array.isArray(current);
    const answer = chosen ? CHOSEN : current;
    const box = (player) =>
      el("label", {},
        el("input", {
          type: "checkbox", name: `${name}-${player.id}`, "data-player": player.id, checked: current.includes(player.id),
          onchange: (e) => set(e.target.checked ? [...current, player.id] : current.filter((id) => id !== player.id)),
        }),
        el("span", {}, player.name));
    root.replaceChildren(
      el("select", {
        name, "aria-label": name,
        onchange: (e) => set(e.target.value === CHOSEN ? [] : e.target.value),
      }, choices.map(([id, text]) => el("option", { value: id, selected: id === answer }, text))),
      ...(chosen ? (players.length ? players.map(box) : [el("small", {}, t("NoPlayersYet"))]) : []),
    );
  }
  render();
  root.read = () => current;
  return root;
}
