/*
 * Map mode: the full screen overlay, the pointer, the keys and what is
 * selected. Features answer for what is under the pointer; what nobody claims
 * moves the map.
 */

import { createHistory } from "../core/history.js";
import { button, el } from "./dom.js";
import { createLegend } from "./legend.js";

const PAN_KEYS = {
  ArrowLeft: [1, 0], KeyA: [1, 0], ArrowRight: [-1, 0], KeyD: [-1, 0],
  ArrowUp: [0, 1], KeyW: [0, 1], ArrowDown: [0, -1], KeyS: [0, -1],
};
const TYPING = "input, select, textarea, [contenteditable]";
// A window of Foundry above the map keeps its own keys.
const WINDOW = ".application, .app";

export function createShell({ t, camera, surface, store, registry, user, saveFilters }) {
  const history = createHistory();
  // The tool is a drawing under way: it takes the pointer and the keys first.
  const state = { open: false, edit: false, selection: null, tool: null };
  let root = null;
  let parts = null;
  let drag = null;
  let frame = 0;
  let toastTimer = 0;

  // Whether the user is one who edits the map; also what shows them its marks.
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

  /** Show a page of the map: {type, id}, or nothing. */
  function select(route, options = {}) {
    state.selection = route;
    if (!route) panel(null);
    registry.each("selected", route, options);
    redraw();
  }

  async function run(command) {
    try {
      const undo = await command();
      if (typeof undo === "function") history.push(undo);
      else if (typeof undo?.undo === "function") history.push(undo.undo);
      return undo ?? true;
    } catch (error) {
      console.error("citymap |", error);
      toast(t("SaveFailed"));
      store.refresh();
      return false;
    }
  }

  async function undo() {
    try {
      if (!(await history.undo())) toast(t("NothingToUndo"));
    } catch (error) {
      console.error("citymap |", error);
      toast(t("UndoFailed"));
    }
  }

  const cursor = (name) => root?.setAttribute("data-cursor", name ?? "");

  /**
   * Start a drawing, ending one under way, or end it with nothing.
   *
   * @param {{click, doubleClick, hover, key, cancel}|null} tool
   */
  function useTool(tool) {
    const old = state.tool;
    state.tool = tool;
    if (old && old !== tool) old.cancel();
    cursor(tool ? "crosshair" : null);
    redraw();
  }

  function setEdit(on) {
    // Asking to edit comes back to the present first.
    if (on && store.view?.turn) store.setFilters({ ...store.filters, turn: null });
    state.edit = on && canEdit();
    root.classList.toggle("cm-editing", state.edit);
    parts.edit.classList.toggle("cm-on", state.edit);
    registry.each("mode", state.edit);
    store.refresh();
  }

  /* ---- pointer ---------------------------------------------------- */
  const world = (event) => camera.toWorld(event.clientX, event.clientY);

  function menu(items, x, y) {
    // What acts on the very thing under the pointer comes first.
    const ordered = [...items].sort((a, b) => Number(!!b.first) - Number(!!a.first));
    parts.menu.replaceChildren(
      ...ordered.map(({ label, run: action }) => button(label, () => { parts.menu.hidden = true; action(); })),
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
      const claim = event.button === 0 && !state.tool ? registry.first("grab", world(event), event) : null;
      drag = { x: event.clientX, y: event.clientY, moved: false, claim };
      area.setPointerCapture(event.pointerId);
    });
    area.addEventListener("pointermove", (event) => {
      if (!drag) {
        if (state.tool) return state.tool.hover(world(event), event);
        const [first] = registry.collect("hover", world(event), event);
        parts.where.textContent = first?.name ?? "—";
        area.classList.toggle("cm-pointing", !!first);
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
      else if (moved || event.button !== 0) return;
      else if (state.tool) state.tool.click(world(event), event);
      else if (!registry.ask("click", world(event), event)) select(null);
    });
    area.addEventListener("pointercancel", () => {
      drag?.claim?.cancel?.();
      drag = null;
    });
    area.addEventListener("dblclick", (event) => {
      if (state.tool) return state.tool.doubleClick();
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
    // A document dropped on the map belongs to the module, never to the scene.
    area.addEventListener("dragover", (event) => event.preventDefault());
    area.addEventListener("drop", (event) => {
      event.preventDefault();
      event.stopPropagation();
      registry.ask("drop", world(event), event);
    });
  }

  /* ---- keys ------------------------------------------------------- */
  function key(event) {
    if (event.target.closest?.(WINDOW)) return;
    const typing = event.target.matches?.(TYPING);
    if (typing && event.key !== "Escape") return;
    const command = event.ctrlKey || event.metaKey;
    if (command && event.code !== "KeyZ") return;
    // While the map is open, no key reaches the scene underneath.
    event.stopImmediatePropagation();
    event.preventDefault();
    if (typing) return event.target.blur();
    if (command) return undo();
    if (state.tool?.key(event)) return;
    if (registry.ask("key", event)) return;
    if (event.altKey) return;
    if (event.code === "Escape") {
      if (!parts.menu.hidden || !parts.results.hidden) parts.menu.hidden = parts.results.hidden = true;
      else if (state.selection || !parts.panel.hidden) select(null);
      else close();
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
  // Releases of handled keys must not reach the scene either.
  const swallow = (event) => {
    if (!event.target.matches?.(TYPING) && !event.target.closest?.(WINDOW)) event.stopImmediatePropagation();
  };

  const fit = () => camera.frame(camera.sceneBox(), free(), 4);

  // The side buttons of a mouse go through the reader's history, and never
  // leave the game as the browser's would.
  function mouseNav(event) {
    if (![3, 4].includes(event.button)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.type === "mouseup") registry.ask("travelHistory", event.button === 3 ? -1 : 1);
  }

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
    const legend = createLegend({ t, sections: () => registry.collect("legend", store.view) });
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
      markers: el("div", { class: "cm-markers" }),
    };
    const area = el("div", { class: "cm-surface" });
    pointer(area);
    root = el("div", { id: "citymap", class: "cm-theme-night-city" },
      area,
      parts.markers,
      el("header", { class: "cm-panel cm-top" },
        el("div", { class: "cm-title" }, el("b", {}, store.snapshot.name), el("small", {}, t("Title"))),
        parts.search,
        el("div", { class: "cm-tools" },
          button(t("Atlas"), () => select({ type: "atlas", id: "" }, { frame: false }), { class: "cm-data cm-atlas" }),
          edit,
          button(t("Sidebar"), () => document.body.classList.toggle("citymap-sidebar"), { class: "cm-sidebar" }),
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
        button(t("Fit"), fit, { class: "cm-fit" })),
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
    surface.hideSceneLayers(true);
    window.addEventListener("mousedown", mouseNav, true);
    window.addEventListener("mouseup", mouseNav, true);
    parts.legend.render();
    registry.each("opened");
    redraw();
  }

  function close({ restore = true } = {}) {
    if (!state.open) return;
    state.open = false;
    state.edit = false;
    state.selection = null;
    state.tool = null;
    window.removeEventListener("keydown", key, true);
    window.removeEventListener("keyup", swallow, true);
    registry.each("closed");
    history.clear();
    surface.hideSceneLayers(false);
    window.removeEventListener("mousedown", mouseNav, true);
    window.removeEventListener("mouseup", mouseNav, true);
    surface.destroy();
    root.remove();
    root = parts = drag = null;
    document.body.classList.remove("citymap-open", "citymap-sidebar");
    if (restore) camera.restore();
  }

  store.subscribe((view) => {
    if (!state.open) return;
    if (!view) return close();
    parts.legend.render();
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
    select,
    run,
    canEdit,
    setEdit,
    toggle: () => (state.open ? close() : open()),
    cursor,
    useTool,
    /** The layer for markers kept at the edge of the screen. */
    markers: () => parts?.markers,
  };
}
