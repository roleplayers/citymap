# City Map

A system agnostic module for Foundry VTT 14 that turns a scene into an
interactive map.

## Install

Extract the release zip into `Data/modules/citymap`, restart Foundry, then
enable **City Map** in *Manage Modules*.

## Use

Open a scene with a map and press `M`. The Gamemaster is asked once to set the
scene up as a map.

| Everyone                  | How                                      |
| ------------------------- | ---------------------------------------- |
| Move, zoom                | Drag, wheel, arrows or `WASD`            |
| Read a limit, route, place | Click it                                |
| Search                    | `/`                                      |
| Atlas                     | The **Atlas** button                     |
| Back and forward          | `Alt` + arrows, `Backspace`              |
| Own pin, marker           | Right click the map                      |
| Marker on the open place  | `G`                                      |
| Legend, whole map, close  | `L`, `F`, `Esc` or `M`                   |

## Legend and reader

- Click a legend row to switch it on or off.
- `Shift` + click **solos** it: of its group (limit types, route types, zones,
  factions or place types) only the soloed show. Solo as many as you like; their
  switches turn red. While a group has a solo, clicking its rows adds and removes
  solos; with the last one gone, the switches rule again.
- **Back** and **Forward** at the top of a page (or `Alt` + arrows, `Backspace`,
  the side buttons of a mouse) go through the pages read. A link in a text to a
  page of the map or to a journal page opens in the reader; actors, items and the
  like open as Foundry opens them.
- A **secret block** of a text (made in Foundry's editor) is read by the
  Gamemaster only, framed in red; **Reveal** on it shows it to players.

While the map is open, Foundry's own pins and regions are not drawn.

## Many at once

The window of a limit type, route type, zone, faction or place type (the pencil
in the legend, Edit map; **No type** has one too) lists everything of it with who
sees each. Change one, or search the list and **Set all listed**. Changes there
are saved at once, and `Ctrl` + `Z` takes them back. The visibility of a type is
its own: players see an item only if both allow it.

## Limits (Gamemaster)

A **limit** is any boundary: a district, a kingdom, a diocese, a biome. Limits
belong to **limit types**, each switched on and off together.

Switch **Edit map** on:

| Action                      | How                                             |
| --------------------------- | ----------------------------------------------- |
| New type, or change one     | The **+** beside **Limits**, or the pencil      |
| Draw a limit                | **New limit**, click the corners, `Enter`       |
| Move a corner               | Drag a square handle                            |
| Add a corner                | Drag a small handle in the middle of an edge    |
| Remove a corner             | Right click it, or select it and press `Delete` |
| Move the whole limit        | `Shift` + drag inside it                        |
| Stop snapping to neighbours | Hold `Alt`                                      |
| New place, move a place     | Right click, **New place here**; drag the pin   |
| Undo                        | `Ctrl` + `Z`                                    |

A limit's name has the centre of the limit. Under a heatmap its value shows
below the name, for the limit under the pointer or selected.

## Routes

A **route** is a line over the map: a road, a rail, a river, a patrol. Routes
belong to **route types**, each with a colour, solid or dashed, switched on and
off together. Switch **Edit map** on:

| Action                      | How                                                  |
| --------------------------- | ---------------------------------------------------- |
| New type, or change one     | The **+** beside **Routes**, or the pencil           |
| Draw a route                | **New route**, click the corners, double click       |
| Take back the last corner   | `Backspace` while drawing; `Esc` cancels             |
| Move a corner               | Select the route and drag a square handle            |
| Add a corner                | Drag a small handle in the middle of a stretch       |
| Remove a corner             | Right click it, or select it and press `Delete`      |
| Move the whole route        | `Shift` + drag it                                    |
| Carry it on, turn it round  | **Extend** and **Reverse** on its page               |
| Stop snapping               | Hold `Alt` (corners snap to places and other corners) |

A first route makes a type if there is none. A new route is the Gamemaster's
until revealed. Its page shows its length (with a map scale), the limits it
crosses and the places along it; a limit's page lists the routes through it.

## Zones of influence

Territory computed from pins: gangs, armies, guilds, faiths. Switch **Edit map**
on:

| Action                    | How                                                           |
| ------------------------- | ------------------------------------------------------------- |
| New zone                  | The **+** beside **Influence**                                |
| New faction               | **New faction**                                               |
| Set the scale             | **Calibrate scale**: click two points and type their distance |
| Place pins of a faction   | The **⊕** beside it, then click the map; `Esc` ends           |
| Move a pin                | Drag it; the borders follow                                   |
| Remove a pin              | Right click it, or select it and press `Delete`               |
| Radius of one pin         | On the pin's page                                             |

Each zone has a **mode**:

| Mode             | Territory                                                              |
| ---------------- | ---------------------------------------------------------------------- |
| Radius           | Each pin reaches a circle; factions overlap                            |
| Voronoi          | The whole map goes to the nearest pin; no scale needed                 |
| Radius + Voronoi | Borders between neighbours, cut at each pin's radius. A stronger pin pushes the border and can swallow a weak one |

A zone's **shading** is one of two:

| Shading           | Look                                                                    |
| ----------------- | ----------------------------------------------------------------------- |
| Gradient          | Strongest at the pin and thinning to its reach; overlapping colours run into one another |
| Flat with borders | Even colour with borders; contested ground is hatched                    |

With a radius, **contested ground** (where two factions both reach) shows both
factions, or the holder only. The module settings give the default mode, overlap
and shading; a zone may set its own. A new zone is the Gamemaster's until shared,
and every player can switch zones and factions on and off.

**Hidden pins**: when a player sees some pins of a zone and not others, the
hidden ones still **shape what the player sees**, so that a shared pin shows the
ground it really holds: borders stop at the hidden rival and contested colours
thin, with nothing of the rival shown. The statistics call that ground
**Unknown**. A zone may instead let hidden pins **count for nothing** to
players, who then see each shared pin's full reach. Attribute values never count
pins the reader does not see.

**Keep inside**, on a pin's page, stops its influence at the border of the limit
of the chosen type that holds the pin. Flat shapes ignore the holes of a limit.

## Barriers

A route or a limit may stand against influence: a river, a wall, a dead zone.
Under **Edit map**, choose **Barrier** on its page, or in the window of a route
type for every route of it:

| Choice        | Effect                                                    |
| ------------- | --------------------------------------------------------- |
| Not a barrier | Nothing changes                                           |
| Blocks        | Nothing gets across                                       |
| Weakens       | Only the share you give gets across                       |
| As its type   | A route does what its type says                           |

A barrier stands against every zone, or one you choose. Influence goes straight
from its pin: what lies behind a barrier is weakened, and it does not flow
around. A limit as a barrier acts on whatever crosses its border, either way.
Barriers act on the map, on the values and on the statistics, also for those who
cannot see the route or limit. A flat zone with a barrier is drawn in even
colours without borders. While editing, barriers show as red dashes.

## Turns

A **turn** saves the map as it stands: the influence pins and what limits,
routes, places, zones and factions carry. Under **Edit map**, press the **+**
beside **Turns**. A turn is the Gamemaster's until shared.

- Click a turn in the legend to look at the map as it stood; **Back to now**
  returns. Looking changes nothing, and nothing is edited meanwhile.
- **Play** shows the turns in order and ends on the present.
- A limit's statistics show what changed since the turn before the one shown, or
  since the last turn.

**Restore onto the map**, in a turn's window, makes the map stand as it did:
influence pins return to their places and values, zones and factions take back
their values and radius, and pins placed since are removed (a place that had
become a pin goes back to being a place). Limits, routes and places made since
stay; barriers are not part of a turn. It asks first, and `Ctrl` + `Z` takes it
back while the map stays open.

## Attributes

An **attribute** is a number the map keeps: security, wealth, faith. Create it
with the **+** beside **Attributes** (Edit map). A new attribute is the
Gamemaster's until shared. Click it in the legend to draw it as a **heatmap**
over the limits.

Limits, zones, factions, route types, routes, places, influence pins and player
pins each choose the attributes they carry, on their page or form:

| Value     | Meaning                                  |
| --------- | ---------------------------------------- |
| Inherit   | Carried, and left as what is under it    |
| Set to    | Replaces what is under it                |
| Adjust by | Adds to it, or takes from it with a "−"  |

The order, weakest first: **limits, influence** (zone, faction, pin), **routes**
(type, route), **places, player pins**. A page shows each value and where it
comes from.

A route's page shows the average of the values along it, with what the route
itself sets or adjusts. How far a route's value goes reads **Own page**, **Band
along it** or **Limits it crosses**.

An attribute defines, and a place or player pin may change:

- **How far a value goes:** its own page only, a radius around it (needs the map
  scale), or the whole limit holding it: of each limit type, the smallest one.
- **Several on one spot** (influence pins too): weighted average, the strongest,
  sum, the highest or the lowest. A nearer pin weighs more.

A heatmap colours each limit with its own value and with what covers the whole of
it. **Shaded**, under the attribute in the legend, shows instead how the value
varies from spot to spot, with what covers only part of a limit. An attribute
that **fades with distance** gives what a pin, a place or a route changes in full
at the source only, less and less towards the edge of its reach.

A limit's page has **Statistics**: for each zone, who dominates, the share of
each faction, and the ground contested or held by none; for each attribute, its
average and its lowest and highest across the limit. They count only what the
reader may see. A player's pin changes values only for those who see the pin.

## Pages

Every limit and place has a page. **Edit entry** opens its editor:

- **Description:** a journal page, written with Foundry's editor.
- **Facts:** free label and value pairs.
- **Links:** drag actors, journals or scenes onto the page or onto the map (open
  the **Sidebar** to reach them). Add pictures with **Add picture**.
- **Visibility:** each page, fact and link is for everyone, the Gamemaster or
  chosen players. New places and new links start hidden. **Reveal to players**
  opens a page and its description to all.

A scene link has **Travel**. Who may use it is a world setting, which each link
may override, with chosen players too; the scene must also be one the player may
view. **Bring players** takes the connected players there. `M` on that scene
leads back to the map.

Places that fall inside a limit are listed on its page.

## Types and pictures of places

A **place type** has a colour, a picture and a visibility: create it with the
**+** beside **Places** (Edit map). Pick one of the module's glyphs or a picture
of your own. A place takes one or more types on its page, and may have its own
picture. Click a type in the legend to switch its places off; `Alt` + click shows
only that one. A faction may have a picture too, shown on its influence pins. A
type hidden from a player hides the places that have no other type.

## Map packages

**Import City Map**, at the top of the Scenes sidebar, makes a whole map of a
package: a folder in your data folder holding `map.json` and its pictures, with
the scene, limits, places, influence pins, routes and journals. Importing again
adds only what is missing and changes nothing you already have, except for
corrections a package carries for passages nobody touched; something you deleted
comes back.

The module ships no map and no book content.

## Who sees what

Limit types, limits, route types, routes, zones, factions, places, attributes,
descriptions, facts and links each have **Visible to**: everyone, the
Gamemaster, or **chosen players**. The Gamemaster sees everything, marked "(GM)"
or "(some)" where players are left out. The pins of a hidden zone or faction are
hidden too, and do not shape the territory a player sees. A description's journal
follows the visibility of its page.

Under **Edit map**, **What players may do** sets, for this map, who may make pins
of their own, share them and give them attribute values.

## Own pins

Pins and one marker per user. A pin is private, or shared with the Gamemaster,
with chosen players or with the party. The **Gamemaster sees every pin and
marker**. The values of a private pin stay out of the Gamemaster's map until
**Count private pins** is switched on.

Foundry sends world data to every client: "private" and "hidden" are interface
rules, not protection against someone who inspects their browser.

## Data

Limits are Foundry regions and places are map notes, so the core tools still see
them. The rest is kept in flags of the scene, those documents and the users.

## Fonts

See `themes/night-city/fonts/OFL.txt`.
