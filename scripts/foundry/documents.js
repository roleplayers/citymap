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
