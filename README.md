# City Map

A system agnostic module for Foundry VTT 14 that turns a scene into an
interactive map. Early version: areas and map mode.

## Install

Extract the release zip into `Data/modules/citymap`, then enable **City Map** in
*Manage Modules*.

## Use

1. Open a scene with a map and press `M`. The Gamemaster is asked once to set the
   scene up as a map.
2. Drag to move, wheel to zoom, click an area to read its name, `L` for the
   legend, `/` to search, `F` for the whole map, `Esc` to go back.
3. The Gamemaster switches **Edit map** on to work on areas:

| Action                      | How                                            |
| --------------------------- | ---------------------------------------------- |
| Draw a new area             | **New area**, click the corners, `Enter`       |
| Move a corner               | Drag a square handle                           |
| Add a corner                | Drag a small handle in the middle of an edge   |
| Remove a corner             | Right click it, or select it and press `Delete` |
| Move the whole area         | `Shift` + drag inside it                       |
| Stop snapping to neighbours | Hold `Alt`                                     |
| Undo                        | `Ctrl` + `Z`                                   |

Areas are ordinary Foundry regions. An area drawn as a rectangle, circle or
ellipse with the core tools is converted to a polygon before its corners can be
edited.

Players see the areas that are visible to them and switch layers on and off in
their own browser. Foundry sends world data to every client: hiding is an
interface rule, not protection against someone who inspects their browser.

## Fonts

See `themes/night-city/fonts/OFL.txt`.
