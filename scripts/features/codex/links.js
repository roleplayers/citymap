/* The links of a page: actors, journals, scenes with travel, and pictures. */

import { mayTravel } from "../../core/entry.js";
import { mark } from "../../ui/audience.js";
import { button, el } from "../../ui/dom.js";

const GROUPS = [
  ["Characters", ["Actor"]],
  ["Journals", ["JournalEntry", "JournalEntryPage"]],
  ["Scenes", ["Scene"]],
];

export function picture(src, alt, enlarge, cls = "") {
  return el("button", { type: "button", class: `cm-shot ${cls}`, title: alt, onclick: () => enlarge(src) },
    el("img", { src, alt, loading: "lazy" }));
}

export function linkSections(links, { t, shell, documents, user, travelDefault, travel, enlarge }) {
  function row(link) {
    const thumb = el("i", {});
    const name = el("span", {}, link.label);
    const node = el("button", {
      type: "button",
      class: "cm-item",
      "data-link": link.id,
      onclick: async () => {
        if (!(await documents.open(link.uuid))) shell.toast(t("MayNotOpen"));
      },
    }, thumb, name, el("em", {}, user().isGM ? mark(t, link.visible) : ""));
    // The name and picture follow the document, if this user may know them.
    documents.resolve(link.uuid).then(({ img, missing }) => {
      if (missing) name.textContent = `${link.label} — ${t("Missing")}`;
      if (img) thumb.replaceChildren(el("img", { src: img, alt: "" }));
    });
    return node;
  }

  function sceneRow(link) {
    return el("div", { class: "cm-scene" },
      row(link),
      el("div", { class: "cm-actions" },
        mayTravel(link, user(), travelDefault())
          ? button(t("Travel"), () => travel(link), { class: "cm-primary cm-travel" })
          : null,
        user().isGM ? button(t("BringPlayers"), async () => {
          const count = await documents.bring(link.uuid);
          shell.toast(count ? t("Brought", { count }) : t("NoPlayers"));
        }, { class: "cm-data" }) : null));
  }

  const sections = GROUPS.map(([title, types]) => {
    const list = links.filter((l) => types.includes(l.type));
    return list.length
      ? el("section", { "data-group": title }, el("h3", {}, t(title)), list.map(title === "Scenes" ? sceneRow : row))
      : null;
  });
  const pictures = links.filter((l) => l.type === "image");
  if (pictures.length) {
    sections.push(el("section", { "data-group": "Pictures" }, el("h3", {}, t("Pictures")),
      el("div", { class: "cm-gallery" }, pictures.map((l) => picture(l.path, l.label, enlarge)))));
  }
  return sections.filter(Boolean);
}
