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
| Read a limit or a place   | Click it                                 |
| Search                    | `/`                                      |
| Atlas                     | The **Atlas** button                     |
| Back and forward          | `Alt` + arrows, `Backspace`              |
| Own pin, marker           | Right click the map                      |
| Marker on the open place  | `G`                                      |
| Legend, whole map, close  | `L`, `F`, `Esc` or `M`                   |

## Limits and heatmaps (Gamemaster)

A **limit** is any boundary: a district, a kingdom, a diocese, a biome. Limits
belong to **limit types**, each switched on and off together.

Switch **Edit map** on:

| Action                      | How                                             |
| --------------------------- | ----------------------------------------------- |
| New type, or change one     | **New type**, or the pencil beside it           |
| Draw a limit                | **New limit**, click the corners, `Enter`       |
| Move a corner               | Drag a square handle                            |
| Add a corner                | Drag a small handle in the middle of an edge    |
| Remove a corner             | Right click it, or select it and press `Delete` |
| Move the whole limit        | `Shift` + drag inside it                        |
| Stop snapping to neighbours | Hold `Alt`                                      |
| New place, move a place     | Right click, **New place here**; drag the pin   |
| Undo                        | `Ctrl` + `Z`                                    |

A **heatmap** is a number per limit shown as a colour scale: security, wealth,
faith. Create it with **New heatmap**, give each limit its value on its page, and
click it in the legend. A new heatmap is the Gamemaster's until shared.

## Pages

Every limit and place has a page. **Edit entry** opens its editor:

- **Description:** a journal page, written with Foundry's editor.
- **Facts:** free label and value pairs.
- **Links:** drag actors, journals or scenes onto the page or onto the map (open
  the **Sidebar** to reach them). Add pictures with **Add picture**.
- **Visibility:** each page, fact and link is for everyone or the Gamemaster.
  New places and new links start hidden. **Reveal to players** opens a page and
  its description.

A scene link has **Travel**. Who may use it is a world setting, which each link
may override; the scene must also be one the player may view. **Bring players**
takes the connected players there. `M` on that scene leads back to the map.

Places that fall inside a limit are listed on its page.

## Own pins

Pins and one marker per user, private by default, shareable with the party or the
Gamemaster. Foundry sends world data to every client: "private" and "hidden" are
interface rules, not protection against someone who inspects their browser.

## Data

Limits are Foundry regions and places are map notes, so the core tools still see
them. The rest is kept in flags of the scene, those documents and the users.

## Fonts

See `themes/night-city/fonts/OFL.txt`.
