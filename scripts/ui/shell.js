/*
 * Map mode: the full screen overlay, the pointer and the keys. Features answer
 * for what is under the pointer; what nobody claims moves the map.
 */

import { createHistory } from "../core/history.js";
import { button, el } from "./dom.js";
import { createLegend } from "./legend.js";

const PAN_KEYS = {
  ArrowLeft: [1, 0], KeyA: [1, 0], ArrowRight: [-1, 0], KeyD: [-1, 0],
  ArrowUp: [0, 1], KeyW: [0, 1], ArrowDown: [0, -1], KeyS: [0, -1],
};

export function createShell({ t, camera, surface, store, registry, user, saveFilters }) {
  const history = createHistory();
  const state = { open: false, edit: false };
  let root = null;
  let parts = null;
  let drag = null;
  let frame = 0;
  let toastTimer = 0;

  const canEdit = () => user().isGM && !store.snapshot?.readOnly;

  function redraw() {
    if (!state.open || frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (state.open) registry.each("draw", store.view);
    });
  }

  function toast(text, action, run) {
    if (!parts) return;
    parts.toast.replaceChildren(
      el("span", {}, text),
      ...(action ? [button(action, () => { parts.toast.hidden = true; run(); }, { class: "cm-primary" })] : []),
    );
    parts.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (parts && (parts.toast.hidden = true)), 5000);
  }

  function panel(content) {
    if (!parts) return;
    parts.panel.hidden = !content;
    parts.panel.replaceChildren(...(content ? [content] : []));
  }

  // The part of the window the panels leave free.
  const free = () => ({
    left: parts?.legend.root.offsetWidth ?? 0,
    right: parts && !parts.panel.hidden ? parts.panel.offsetWidth : 0,
  });

  async function undo() {
    try {
      if (!(await history.undo())) toast(t("NothingToUndo"));
    } catch (error) {
      console.error("citymap |", error);
      toast(t("UndoFailed"));
    }
  }

  function setEdit(on) {
    state.edit = on && canEdit();
    root.classList.toggle("cm-editing", state.edit);
    parts.edit.classList.toggle("cm-on", state.edit);
    registry.each("mode", state.edit);
    store.refresh();
  }

  /* ---- pointer ---------------------------------------------------- */
  const world = (event) => camera.toWorld(event.clientX, event.clientY);

  function menu(items, x, y) {
    parts.menu.replaceChildren(
      ...items.map(({ label, run }) => button(label, () => { parts.menu.hidden = true; run(); })),
    );
    parts.menu.hidden = !items.length;
    parts.menu.style.left = `${Math.min(x, innerWidth - parts.menu.offsetWidth - 8)}px`;
    parts.menu.style.top = `${Math.min(y, innerHeight - parts.menu.offsetHeight - 8)}px`;
  }

  function pointer(area) {
    area.addEventListener("pointerdown", (event) => {
      parts.menu.hidden = parts.results.hidden = true;
      document.activeElement?.blur();
      if (event.button > 1) return;
      let claim = null;
      if (event.button === 0) {
        for (const answer of registry.collect("grab", world(event), event)) claim ??= answer;
      }
      drag = { x: event.clientX, y: event.clientY, moved: false, claim };
      area.setPointerCapture(event.pointerId);
    });
    area.addEventListener("pointermove", (event) => {
      if (!drag) {
        const names = registry.collect("hover", world(event), event);
        parts.where.textContent = names[0]?.name ?? "—";
        area.classList.toggle("cm-pointing", !!names[0]);
        return;
      }
      const [dx, dy] = [event.clientX - drag.x, event.clientY - drag.y];
      if (!drag.moved && Math.hypot(dx, dy) < 4) return;
      drag.moved = true;
      if (drag.claim?.move) drag.claim.move(world(event), event);
      else {
        camera.pan(dx, dy);
        area.classList.add("cm-dragging");
      }
      Object.assign(drag, { x: event.clientX, y: event.clientY });
    });
    area.addEventListener("pointerup", (event) => {
      if (!drag) return;
      const { moved, claim } = drag;
      drag = null;
      area.classList.remove("cm-dragging");
      if (claim) claim.end?.(world(event), event, moved);
      else if (!moved && event.button === 0) registry.ask("click", world(event), event);
    });
    area.addEventListener("pointercancel", () => {
      drag?.claim?.cancel?.();
      drag = null;
    });
    area.addEventListener("dblclick", (event) => {
      if (!registry.ask("doubleClick", world(event), event)) camera.zoom(2, event.clientX, event.clientY);
    });
    area.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      menu(registry.collect("menu", world(event), event), event.clientX, event.clientY);
    });
    area.addEventListener("wheel", (event) => {
      event.preventDefault();
      camera.zoom(event.deltaY < 0 ? 1.18 : 1 / 1.18, event.clientX, event.clientY);
    }, { passive: false });
  }

  /* ---- keys ------------------------------------------------------- */
  function key(event) {
    // A window of Foundry above the map keeps its own keys.
    if (event.target.closest?.(".application, .app")) return;
    const typing = event.target.matches?.("input, select, textarea, [contenteditable]");
    if (typing && event.key !== "Escape") return;
    const command = event.ctrlKey || event.metaKey;
    if (command && event.code !== "KeyZ") return;
    if (event.altKey) return;
    // While the map is open, no key reaches the scene underneath.
    event.stopImmediatePropagation();
    event.preventDefault();
    if (typing) return event.target.blur();
    if (command) return undo();
    if (registry.ask("key", event)) return;
    if (event.code === "Escape") {
      if (!parts.menu.hidden || !parts.results.hidden) parts.menu.hidden = parts.results.hidden = true;
      else if (!registry.ask("back")) close();
      return;
    }
    const direction = PAN_KEYS[event.code];
    if (direction) return camera.pan(direction[0] * 90, direction[1] * 90);
    if (event.code === "KeyM") close();
    else if (event.code === "KeyL") parts.legend.toggleFold();
    else if (event.code === "KeyF") fit();
    else if (event.code === "Slash" || event.key === "/") parts.search.focus();
    else if (["Equal", "NumpadAdd"].includes(event.code)) camera.zoom(1.3);
    else if (["Minus", "NumpadSubtract"].includes(event.code)) camera.zoom(1 / 1.3);
  }
  // Releases and repeats of handled keys must not reach the scene either.
  const swallow = (event) => {
    if (!event.target.matches?.("input, select, textarea") && !event.target.closest?.(".application, .app")) {
      event.stopImmediatePropagation();
    }
  };

  const fit = () => camera.frame(camera.sceneBox(), free(), 4);

  /* ---- search ----------------------------------------------------- */
  function search() {
    const text = parts.search.value;
    const found = text.trim() ? registry.collect("search", text) : [];
    parts.results.hidden = !text.trim();
    const choose = (result) => {
      parts.results.hidden = true;
      parts.search.blur();
      result.run();
    };
    parts.results.replaceChildren(
      ...(found.length
        ? found.map((r) => el("button", { type: "button", onclick: () => choose(r) }, el("span", {}, r.name), el("small", {}, r.meta)))
        : [el("p", {}, t("NothingFound"))]),
    );
  }

  /* ---- open and close --------------------------------------------- */
  function build() {
    const legend = createLegend({ t, store, saveFilters, extra: () => (state.edit ? registry.collect("legend") : []) });
    const edit = button(t("EditMap"), () => setEdit(!state.edit), { class: "cm-danger cm-edit" });
    edit.hidden = !canEdit();
    parts = {
      legend,
      edit,
      search: el("input", {
        class: "cm-search", placeholder: t("Search"), autocomplete: "off",
        oninput: search,
        onkeydown: (e) => e.key === "Enter" && parts.results.querySelector("button")?.click(),
      }),
      results: el("div", { class: "cm-panel cm-results", hidden: true }),
      panel: el("aside", { class: "cm-panel cm-side", hidden: true }),
      menu: el("div", { class: "cm-panel cm-menu", hidden: true }),
      toast: el("div", { class: "cm-panel cm-toast", hidden: true, role: "status" }),
      where: el("div", { class: "cm-panel cm-where" }, "—"),
    };
    const area = el("div", { class: "cm-surface" });
    pointer(area);
    root = el("div", { id: "citymap", class: "cm-theme-night-city" },
      area,
      el("header", { class: "cm-panel cm-top" },
        el("div", { class: "cm-title" }, el("b", {}, store.snapshot.name), el("small", {}, t("Title"))),
        parts.search,
        el("div", { class: "cm-tools" },
          edit,
          button(t("Chat"), () => document.body.classList.toggle("citymap-chat")),
          button("✕", () => close(), { title: t("Close") }))),
      parts.results,
      legend.root,
      parts.panel,
      parts.menu,
      parts.where,
      el("div", { class: "cm-panel cm-hints" }, t("Hints")),
      el("div", { class: "cm-panel cm-zoom" },
        button("−", () => camera.zoom(0.7), { title: t("ZoomOut") }),
        button("+", () => camera.zoom(1.4), { title: t("ZoomIn") }),
        button(t("Fit"), fit)),
      parts.toast,
      el("div", { class: "cm-frame" }),
    );
  }

  function open() {
    if (state.open || !store.snapshot) return;
    build();
    document.body.append(root);
    document.body.classList.add("citymap-open");
    window.addEventListener("keydown", key, true);
    window.addEventListener("keyup", swallow, true);
    state.open = true;
    camera.remember();
    parts.legend.render(store.view);
    registry.each("opened");
    redraw();
  }

  function close({ restore = true } = {}) {
    if (!state.open) return;
    state.open = false;
    state.edit = false;
    window.removeEventListener("keydown", key, true);
    window.removeEventListener("keyup", swallow, true);
    registry.each("closed");
    history.clear();
    surface.destroy();
    root.remove();
    root = parts = drag = null;
    document.body.classList.remove("citymap-open", "citymap-chat");
    if (restore) camera.restore();
  }

  store.subscribe((view) => {
    if (!state.open) return;
    if (!view) return close();
    parts.legend.render(view);
    registry.each("changed", view);
    redraw();
  });

  return {
    state,
    history,
    open,
    close,
    redraw,
    toast,
    panel,
    free,
    canEdit,
    setEdit,
    toggle: () => (state.open ? close() : open()),
    cursor: (name) => root?.setAttribute("data-cursor", name ?? ""),
  };
}
