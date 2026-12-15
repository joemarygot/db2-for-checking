# Templates handoff

**Status:** Built with dummy data. The Create Template editor and the single template page were reworked on screen in this round. No new endpoint and no changed data shape.
**Design source:** the Create Template wireframe and the Figma frames for the editor panels, the colour picker, the tip card and the Hide from Dealers popup. Layout and spacing follow the project scale: 20px page padding, 16px between blocks, 10px inside a block.

## Screens and files

| Screen                                  | Address             | Component                                                                       |
| --------------------------------------- | ------------------- | ------------------------------------------------------------------------------- |
| Templates list                          | `/templates`        | `src/app/features/templates/`                                                   |
| Create Template (editor)                | `/templates/create` | `src/app/features/templates/components/template-editor/`                        |
| Create a template popup                 | `/templates/create` | `src/app/features/templates/components/template-editor/create-template-dialog/` |
| Single template (view and Hide)         | `/templates/:id`    | `src/app/features/templates/components/single-template/`                        |
| Hide from Dealers popup (from the list) | `/templates`        | `src/app/features/templates/components/hide-template-modal/`                    |
| Colour picker (shared)                  | Editor panel        | `src/app/shared/components/color-picker/`                                       |

## Who can open it

Not checked in this work. See [navigation.md](./navigation.md) for menu access.

## Calls

No call was added or changed in this round. The page keeps using the existing templates service calls below; their reply types were not rechecked.

| State    | Method and address                               | Used for                                     |
| -------- | ------------------------------------------------ | -------------------------------------------- |
| Existing | `GET /api/templates`                             | Load the Templates list                      |
| Existing | `GET /api/templates/:id`                         | Load a single template                       |
| Existing | `POST /api/templates`                            | Save a new template from editor              |
| Existing | `DELETE /api/templates/:id`                      | Delete a template                            |
| Proposed | Hide a template from dealers (name to be agreed) | Save the dealers picked in Hide from Dealers |

Interfaces: `src/app/core/services/templates/` (unchanged). The page-only shapes added in this round (`DealerPickerOption`, `HiddenDealer`) live in `src/app/features/templates/interfaces/templates.interfaces.ts` and never go to the API.

## Behaviour

### Create Template (editor)

- **Layout:** 20px of padding around the page, three cards (left panel, canvas, right panel) 16px apart. Panels are 320px wide with 16px padding and a 10px radius.
- **Toolbar:** a centred card with the size pill, undo and redo, zoom, fit, grid and snap. 20px side padding, 12px top and bottom, 12px between items. Buttons are 34px with a 4px radius.
- **Left panel:** Template Name, Zones with Add a zone, Layers, then Layouts. The Layers empty state is a grey box that reads "No zones yet". The hint above the list only shows once a zone exists. Layer cards have 12px padding, a 38px colour box beside the name field, and the Main tag at the right end of the field.
- **Right panel (no zone picked):** Template settings with the gear icon, Description, Resolution (16:9 and 9:16 buttons plus W and H), Background colour and a blue tip card.
- **Right panel (zone picked):** the zone name, Main Zone toggle, position and size, align, stretch, actions and colour. Controls are 36px tall with a 4px radius.
- **Keyboard shortcuts:** a secondary button at the bottom of the right panel opens the list of shortcuts above it. This replaces the always-visible text list.
- **Colour picker:** the colour box opens a custom picker: colour area, hue slider, opacity slider, eyedropper and a hex field. Clicking outside closes it. The eyedropper only works in browsers that offer the EyeDropper feature.
- **Preview and Save:** 40px tall, 16px apart, 4px radius.
- **Create a template popup:** 832 by 490px, 10px radius. A bordered grey frame holds five thumbnails per row (136 by 122.5px, 4px radius). Cancel and "Create & open Editor" are 40px tall, 12px apart. The thumbnail content is unchanged.

### Single template

- **Layout:** the same page padding, cards and spacing as the editor.
- **Zones:** each zone is a 36px outlined row (4px radius), 12px apart. Clicking a row opens that zone's details inside the same card with a slide, and the colour box in the row hides while it is open. Clicking again closes it. Details order: Zone name, Position and size (px) as X, Y, W, H, Colour, Main Zone. Clicking a zone on the preview does the same.
- **Template settings:** gear icon, Resolution with the matching 16:9 or 9:16 button highlighted (read-only), W and H, Background colour and the tip card.
- **Hide from Dealers:** the popup was replaced by a search box in the right panel. Clicking or typing in it opens a list of dealers with checkboxes ("Showing N dealers"). Ticking a dealer hides the template from them straight away. The picked dealers show below as outlined rows with a remove button, and a "N selected • Clear all" line. The list of picked dealers scrolls on its own. When no dealer is picked, a "Visible to all dealers" box fills the space.
- **Hide from Dealers popup on the Templates list:** still a popup. The Template name sits in a read-only box under its own title, and Dealers uses the shared dropdown with checkboxes. Cancel and Hide are 40px tall.

## Differences from the design

- The opacity slider in the colour picker is shown but fixed at 100 %. Zone colours are stored as six-digit hex, so opacity cannot be saved.
- Dark mode colours for the colour picker, tip card, dealer search list and empty state were chosen by eye. Figma has light mode only for these.
- Panel width (320px), the 490px popup height, the 72px layout thumbnails and the 110px empty-state height are estimates from the wireframe.
- The Preview and Save buttons sit in the page header, which is about 13 to 15px further right than the editor cards because the page reserves space for a scrollbar. Not changed.

## Dummy data only

- The dealer list in Hide from Dealers is a fixed list of ten made-up dealers.
- The dealers a template is hidden from are kept on the page only. They are lost when the page reloads.

## Not built and not tested

- The unit tests for the single template page were updated for the new accordion, position and size field and dealer search, but could not be run (the test runner could not start a browser here).
- Specs for the colour picker were not written.
- Nothing was checked in a browser by the author of these changes. All layout values come from the code and the Figma notes.
- The editor on screens narrower than the desktop width was not reviewed.

## Questions for developers

1. What call should save and read the dealers a template is hidden from? One call that takes the full list of dealer ids, or add and remove calls?
2. Should zone colours support opacity? If yes, the colour field needs an agreed format (for example eight-digit hex).
