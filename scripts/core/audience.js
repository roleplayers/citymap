/*
 * Who may: "all", "gm" (the Gamemaster only) or a list of chosen players' ids.
 * The Gamemaster may everything. These are interface rules: Foundry sends world
 * data to every client.
 */

export function normalizeAudience(value, fallback = "all") {
  if (value === "all" || value === "gm") return value;
  if (Array.isArray(value)) return [...new Set(value.filter((id) => typeof id === "string" && id))];
  return fallback;
}

export const includes = (audience, user) =>
  user.isGM || (audience ?? "all") === "all" || (Array.isArray(audience) && audience.includes(user.id));

/** Whether some player is left out. */
export const restricted = (audience) => audience === "gm" || Array.isArray(audience);

/** What a map lets players do with pins of their own. */
export const PERMISSIONS = ["pins", "share", "values"];

export const normalizePermissions = (data) =>
  Object.fromEntries(PERMISSIONS.map((name) => [name, normalizeAudience(data?.[name], "all")]));
