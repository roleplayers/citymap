/*
 * Every user's own pins and waypoint. A pin can be shared with the Gamemaster,
 * with chosen players or with all, within what the map allows; the Gamemaster
 * sees every one. The route planner will later start from the waypoint.
 */

import { ICONS, LIMIT, removePin, savePin } from "../../core/mine.js";
import { searchByName } from "../../core/view.js";
import { button, el } from "../../ui/dom.js";
import { form, heading } from "../../ui/form.js";
import { legendRow } from "../../ui/legend.js";
import { meters } from "../../ui/meters.js";
import { valueField } from "../../ui/values.js";

const REACH = 15;
const hex = (color) => Number.parseInt(color.slice(1, 7), 16);

export function mineFeature({ t, store, shell, camera, surface, commands, user, apply }) {
  let selected = null; // "owner/id"
  let hover = null;

  const key = (pin) => `${pin.owner}/${pin.id}`;
  const own = () => store.snapshot.owners.find((o) => o.id === user().id).mine;
  const find = (id) => store.view?.all.pins.find((p) => key(p) === id);
  const save = (mine) => shell.run(async () => {
    await commands.saveMine(mine);
  });
  const under = ({ x, y }) =>
    [...(store.view?.pins ?? [])].reverse().find((p) => Math.hypot(p.x - x, p.y - y) <= REACH / camera.scale);

  const setWaypoint = (point) =>
    save({ ...own(), waypoint: point && { x: Math.round(point.x), y: Math.round(point.y), share: own().waypoint?.share ?? false } });

  /* ---- drawing ---------------------------------------------------- */
  function draw(view) {
    const g = surface.graphics("mine", 30);
    const labels = surface.labels("mine-names", 35);
    const px = surface.pixels;
    for (const pin of view.pins) {
      const { x, y } = pin;
      const strong = key(pin) === selected || key(pin) === hover;
      const r = px(strong ? 14 : 11);
      const cut = r * 0.45;
      g.lineStyle(px(2), strong ? 0xfcee0a : 0xffffff, 1);
      g.beginFill(hex(pin.color), 1);
      g.drawPolygon([x - r + cut, y - r, x + r, y - r, x + r, y + r - cut, x + r - cut, y + r, x - r, y + r, x - r, y - r + cut]);
      g.endFill();
      surface.label(labels, pin.icon, x, y, { size: 13, color: "#ffffff", font: "CM Jost" });
      if (strong || camera.scale > 0.35) {
        surface.label(labels, pin.own ? pin.name : `${pin.name} (${pin.ownerName})`, x, y + px(25), { size: 12, color: "#fcee0a", font: "CM Tektur" });
      }
    }
    for (const w of view.waypoints) {
      g.lineStyle(px(3), w.own ? 0xfcee0a : 0x00f0ff, 1);
      g.drawCircle(w.x, w.y, px(9));
      g.lineStyle(px(2), w.own ? 0xfcee0a : 0x00f0ff, 0.5);
      g.drawCircle(w.x, w.y, px(22));
      if (!w.own) surface.label(labels, w.ownerName, w.x, w.y + px(34), { size: 12, color: "#00f0ff", font: "CM Tektur" });
    }
    g.lineStyle(0);
    arrow(view.waypoints.find((w) => w.own));
  }

  // An arrow at the edge points to the user's waypoint when it is out of view.
  function arrow(waypoint) {
    const layer = shell.markers();
    if (!layer) return;
    let node = layer.querySelector(".cm-arrow");
    const at = waypoint && camera.toClient(waypoint.x, waypoint.y);
    const { left, right } = shell.free();
    const box = { left: left + 40, right: innerWidth - right - 40, top: 100, bottom: innerHeight - 80 };
    if (!at || (at.x > box.left && at.x < box.right && at.y > box.top && at.y < box.bottom)) return node?.remove();
    if (!node) {
      node = button("➤", () => {
        const now = store.view.waypoints.find((w) => w.own);
        if (now) camera.frame({ x: now.x - 200, y: now.y - 120, width: 400, height: 240 }, shell.free(), Math.max(camera.scale, 0.6));
      }, { class: "cm-arrow", title: t("GoToMarker") });
      layer.append(node);
    }
    const angle = Math.atan2(at.y - innerHeight / 2, at.x - innerWidth / 2);
    node.style.left = `${Math.min(box.right, Math.max(box.left, at.x))}px`;
    node.style.top = `${Math.min(box.bottom, Math.max(box.top, at.y))}px`;
    node.style.transform = `translate(-50%, -50%) rotate(${angle}rad)`;
  }

  /* ---- pages ------------------------------------------------------ */
  const readings = (pin) => meters(store.view, { type: "pin", id: key(pin), x: pin.x, y: pin.y });

  // The choices of sharing the map allows this user.
  function sharing() {
    const choices = [["private", t("Private")], ["gm", t("ShareGm")]];
    if (store.view.may.share) choices.push(["party", t("Party")], ["chosen", t("ChosenPlayers")]);
    return choices;
  }

  function editor(pin, point) {
    const { may, players } = store.view;
    const attributes = valueField({
      t, kind: "pin", attributes: may.values ? store.view.attributes : [], values: pin?.values, scale: store.view.scale,
    });
    // Sharing the map no longer allows reads as shared with the Gamemaster.
    const shared = pin?.share ?? "private";
    const share = !may.share && (shared === "party" || Array.isArray(shared)) ? "gm" : shared;
    const known = pin && find(key({ owner: user().id, id: pin.id }));
    shell.panel(form({
      t,
      extra: el("div", {}, known ? readings(known) : null, attributes.node),
      kicker: t("MyPin"),
      title: pin ? pin.name : t("NewPin"),
      labels: { save: t("Save"), remove: t("Delete"), close: t("Close") },
      fields: [
        { name: "name", label: t("Name"), value: pin?.name ?? "", required: true, maxLength: 60 },
        { name: "icon", label: t("Icon"), value: pin?.icon ?? ICONS[0], options: ICONS.map((i) => [i, i]) },
        { name: "color", label: t("Colour"), type: "color", value: pin?.color ?? "#ff2a6d" },
        { name: "note", label: t("Note"), value: pin?.note ?? "", maxLength: 500 },
        { name: "share", label: t("SharedWith"), type: "audience", value: share, choices: sharing(), players: players.filter((p) => p.id !== user().id) },
      ],
      cancel: () => shell.select(null),
      remove: pin && (async () => {
        const before = own();
        shell.select(null);
        if (await save(removePin(before, pin.id))) {
          shell.history.push(() => commands.saveMine(before));
          shell.toast(t("Deleted"), t("Undo"), () => shell.history.undo());
        }
      }),
      save: async (values) => {
        if (!values.name) return;
        if (!pin && own().pins.length >= LIMIT) return shell.toast(t("TooManyPins"));
        const id = pin?.id ?? foundry_id();
        // Where attributes are not the user's to give, those there stay stored.
        const carried = may.values ? attributes.values() : own().pins.find((p) => p.id === id)?.values ?? {};
        await save(savePin(own(), { id, x: Math.round(point.x), y: Math.round(point.y), ...values, values: carried }));
        shell.select(null);
      },
    }));
    document.querySelector('#citymap .cm-side [name="name"]')?.focus();
  }
  // Ids only need to differ among one user's pins.
  const foundry_id = () => `m${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;

  const shareName = (share) => t(`Share.${Array.isArray(share) ? "chosen" : share}`);

  function page(pin) {
    if (pin.own) return editor(pin, pin);
    shell.panel(el("div", {},
      button("✕", () => shell.select(null), { class: "cm-close", title: t("Close") }),
      heading(`${t("PinOf")} ${pin.ownerName}`, pin.name),
      el("p", { class: "cm-note" }, pin.note || t("NoNote")),
      user().isGM ? el("p", { class: "cm-note cm-shared" }, `${t("SharedWith")}: ${shareName(pin.share)}`) : null,
      readings(pin),
      el("div", { class: "cm-actions" }, button(t("SetMarker"), () => setWaypoint(pin), { class: "cm-primary" }))));
  }

  return {
    draw,
    selected(route, { frame = true } = {}) {
      selected = route?.type === "mine" ? route.id : null;
      const pin = selected && find(selected);
      if (!pin) return;
      page(pin);
      if (frame) camera.frame({ x: pin.x - 200, y: pin.y - 120, width: 400, height: 240 }, shell.free(), Math.max(camera.scale, 0.6));
    },
    closed() {
      selected = hover = null;
    },
    hover(world) {
      const pin = under(world);
      const id = pin ? key(pin) : null;
      if (id !== hover) {
        hover = id;
        shell.redraw();
      }
      return pin ? [pin] : [];
    },
    click(world) {
      const pin = under(world);
      if (!pin) return false;
      shell.select({ type: "mine", id: key(pin) }, { frame: false });
      return true;
    },
    doubleClick: (world) => !!under(world),
    menu(world) {
      const mine = own();
      return [
        { label: t("SetMarker"), run: () => setWaypoint(world) },
        ...(store.view.may.pins ? [{ label: t("MyPinHere"), run: () => { shell.select(null); editor(null, world); } }] : []),
        ...(mine.waypoint
          ? [
              ...(store.view.may.share
                ? [{ label: mine.waypoint.share ? t("KeepMarker") : t("ShareMarker"), run: () => save({ ...mine, waypoint: { ...mine.waypoint, share: !mine.waypoint.share } }) }]
                : []),
              { label: t("RemoveMarker"), run: () => setWaypoint(null) },
            ]
          : []),
      ];
    },
    key(event) {
      const route = shell.state.selection;
      const target = route && ["limit", "place"].includes(route.type)
        ? store.view.all.places.find((p) => p.id === route.id)
        : null;
      if (event.code !== "KeyG" || !target) return false;
      setWaypoint(target);
      return true;
    },
    legend(view) {
      return {
        order: 40,
        title: t("MyPins"),
        nodes: [
          el("div", { class: "cm-layer" }, legendRow({
            name: t("PinsOnMap"),
            color: "#fcee0a",
            count: view.all.pins.length,
            on: view.filters.mine !== false,
            data: { "data-mine": "true" },
            onclick: () => apply({ ...store.filters, mine: store.filters.mine === false }),
          })),
          ...view.all.pins.filter((p) => p.own).map((pin) =>
            el("button", { type: "button", class: "cm-item", style: `--c:${pin.color}`, onclick: () => shell.select({ type: "mine", id: key(pin) }) },
              el("i", {}), el("span", {}, pin.name), el("em", {}, shareName(pin.share)))),
          view.all.pins.some((p) => p.own) ? null : el("p", { class: "cm-note" }, t(view.may.pins ? "NoPins" : "PinsNotAllowed")),
          // The Gamemaster sees private pins; their values count only when asked.
          user().isGM
            ? el("div", { class: "cm-layer" }, legendRow({
                name: t("CountPrivate"),
                color: "#ff2a6d",
                on: view.filters.privatePins === true,
                data: { "data-private": "true" },
                onclick: () => apply({ ...store.filters, privatePins: !store.filters.privatePins }),
              }))
            : null,
        ],
      };
    },
    search(text) {
      return searchByName(store.view.all.pins, text, 5).map((pin) => ({
        name: pin.name,
        meta: pin.own ? t("MyPin") : pin.ownerName,
        run: () => shell.select({ type: "mine", id: key(pin) }),
      }));
    },
    /** The marker button on a place's page. */
    actions(route) {
      const place = route.type === "place" && store.view.all.places.find((p) => p.id === route.id);
      return place ? button(t("SetMarker"), () => setWaypoint(place), { class: "cm-primary cm-marker" }) : [];
    },
  };
}
