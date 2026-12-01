/* The world's documents as the reader needs them: seen, opened, travelled to. */

const text = () => foundry.applications.ux.TextEditor.implementation;
const find = async (uuid) => (uuid ? fromUuid(uuid) : null);
const may = (document, level = "OBSERVER") => !!document?.testUserPermission(game.user, level);

export function createDocuments() {
  return {
    dragData: (event) => text().getDragEventData(event),

    async describeDrop(data) {
      const document = await find(data?.uuid);
      return document ? { type: document.documentName, uuid: document.uuid, name: document.name } : null;
    },

    /** The picture and availability of a linked document. */
    async resolve(uuid) {
      const document = await find(uuid);
      if (!document) return { missing: true };
      const open = document.documentName === "Scene" || may(document, "LIMITED");
      return { name: document.name, img: open ? (document.img ?? document.thumb ?? null) : null, open };
    },

    async open(uuid) {
      const document = await find(uuid);
      if (!may(document, "LIMITED")) return false;
      if (document.documentName === "JournalEntryPage") {
        await document.parent.sheet.render(true, { pageId: document.id });
      } else await document.sheet.render(true);
      return true;
    },

    /** The text of a description page as this user may read it, or null. */
    async description(uuid) {
      const page = await find(uuid);
      if (!may(page)) return null;
      const html = await text().enrichHTML(page.text?.content ?? "", { secrets: page.isOwner, relativeTo: page });
      return { html, editable: page.isOwner };
    },

    /**
     * The journal page a link leads to: for a whole journal, the first page the
     * user may read. Null if the link is to something else; without a uuid if
     * the user may not read it.
     */
    journalPage(uuid) {
      const found = uuid && !uuid.startsWith("Compendium.") ? fromUuidSync(uuid) : null;
      if (!["JournalEntry", "JournalEntryPage"].includes(found?.documentName)) return null;
      const page = found.documentName === "JournalEntryPage"
        ? found
        : [...found.pages].sort((a, b) => a.sort - b.sort).find((p) => may(p));
      return may(page) && page.type === "text" ? { uuid: page.uuid, name: page.name } : { uuid: null, name: null };
    },

    /** Ask before something that changes much; false if refused or closed. */
    confirm: async (title, body) =>
      !!(await foundry.applications.api.DialogV2.confirm({
        window: { title }, content: `<p>${foundry.utils.escapeHTML(body)}</p>`, rejectClose: false,
      })),

    async toggleSecret(uuid, change) {
      const page = await find(uuid);
      if (page?.isOwner) await page.update({ "text.content": change(page.text.content) });
    },

    async editPage(uuid) {
      const page = await find(uuid);
      if (page?.isOwner) await page.sheet.render(true);
    },

    pickImage(callback) {
      const Picker = foundry.applications.apps.FilePicker.implementation;
      new Picker({ type: "image", callback }).render(true);
    },

    async travel(uuid) {
      const scene = await find(uuid);
      if (!scene) return false;
      await scene.view();
      return true;
    },

    async bring(uuid) {
      const scene = await find(uuid);
      const players = game.users.filter((u) => u.active && !u.isSelf);
      scene?.pullUsers(players);
      return players.length;
    },
  };
}
