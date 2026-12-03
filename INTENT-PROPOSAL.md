# Intent proposal: notebook export submenu visibility

The File menu shows an enabled `Save and Export Notebook As` submenu that opens to nothing, between two dividers, on a lab where no notebook has been opened. This document proposes a thirteenth core patch that hides the submenu and its two dividers while no notebook is open. The proposal is written for the extension's developer; `INTENT.md` stays the authority for what the extension must do.

## Observed behaviour

Open the lab, open a terminal, leave every notebook closed, then open File:

- the entry `Save and Export Notebook As` renders enabled with a submenu arrow
- opening it shows an empty submenu
- above and below sit the two separators the same core schema contributes: two dividers with only the empty submenu between them
- the notebook commands around it (Save, Save As, Rename, Download) are greyed, which is correct for a terminal

Reproduced on JupyterLab 4.6.6 with a terminal tab active and no notebook opened in the session.

## Why core behaves this way

- The installed Python package ships `jupyterlab/schemas/@jupyterlab/notebook-extension/export.json`, which contributes three items to `jp-mainmenu-file`, all at rank 10: a separator, the submenu `jp-mainmenu-file-notebookexport` labelled `Save and Export Notebook As`, and a second separator. The menu factory builds all three at startup, notebook or no notebook.
- The core plugin `@jupyterlab/notebook-extension:export` fills the submenu lazily. It waits for the first `notebookTracker.widgetAdded`, calls `nbconvert.getExportFormats(false)`, then appends one `notebook:export-to-format` item per format. Before the first notebook exists the submenu holds zero items.
- The submenu item carries no command, so no enabled state binds it to the notebook tracker. It stays enabled and opens empty; the separators stay visible.
- No Stellars extension contributes an item to `jp-mainmenu-file`. The label, the submenu id and the separators are core.

## Requested behaviour

- The submenu item and the two separator items immediately next to it are visible if and only if the notebook tracker holds at least one notebook (`notebookTracker.size > 0`)
- Core keeps everything else: the labels, the item order, the lazy fill, and the enablement of each `notebook:export-to-format` item
- Switching between a notebook tab and a terminal tab does not change the File menu: the submenu stays, and core greys the entries when the active tab is not a notebook
- Opening the first notebook shows the submenu and the two dividers; closing the last notebook hides all three
- A workspace restore adds its notebooks after extension activation, so the same tracker signals bring the submenu back without extra work

## Decisions in this proposal

| Decision                 | Choice                                                                                                        | Reason                                                                                                            |
| ------------------------ | ------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Visibility trigger       | `notebookTracker.size > 0`                                                                                    | The File menu contents must not change on every tab switch                                                        |
| Separator identification | The items at `index - 1` and `index + 1` around the submenu, hidden only when each has `type === 'separator'` | Core gives the separators no id; positions are stable because all three come from one schema block at one rank    |
| File menu access         | The `IMainMenu` token, `mainMenu.fileMenu`                                                                    | The supported API; adds `@jupyterlab/mainmenu` (^4.6.0) to dependencies, which the package does not declare today |
| Submenu absent           | Return without patching                                                                                       | A later JupyterLab may rename or drop the submenu; the switch must stay harmless then                             |

## Implementation sketch

- Slug `notebook-export-menu`; plugin id `@stellarshenson/jupyterlab-core-patches-extension:notebook-export-menu`; switch key `jupyterlab_notebook_export_menu_fix`, placed alphabetically between `jupyterlab_markdown_viewer_toc_fix` and `jupyterlab_other_file_type_menu_fix`
- Follow the house pattern: `requires: [IMainMenu, INotebookTracker]`, `optional: [ISettingRegistry]`; `isPatchEnabled(registry, 'jupyterlab_notebook_export_menu_fix')` returns before any patching when the switch is off
- Find the submenu with `mainMenu.fileMenu.items.find(item => item.type === 'submenu' && item.submenu?.id === 'jp-mainmenu-file-notebookexport')`, then take the neighbouring items by index when each has `type === 'separator'`
- One `update()` sets the three `isVisible` flags from `notebookTracker.size > 0` and calls `fileMenu.update()`; connect it to `widgetAdded` and `widgetRemoved`, and run it once at activation. `currentChanged` is not needed, because the trigger is existence, not the active tab
- In `@lumino/widgets` 2.10 the `Menu.IItem` type marks `isVisible` readonly, although the renderer reads the flag at every render; a narrow cast is the smallest way to set it, and JupyterLab's own menu factory sets these runtime flags from settings the same way

## Tests and trackers

- Acceptance criteria through `/project-management:acc-crit` before implementation, one named test per criterion, as the project rules require
- Jest in `src/__tests__/notebook-export-menu.spec.ts`: the update function against a fake File menu (three flags follow the tracker size, `update()` is called); a missing submenu leaves the menu untouched
- Galata in `ui-tests/tests/notebook-export-menu.spec.ts`: startup with a terminal only shows no export submenu and no divider pair; opening a notebook shows the submenu and dividers; closing the last notebook hides them again
- Galata with the switch off restores the stock startup state, the enabled empty submenu between two dividers

## Files to touch

- `src/fixes/notebook-export-menu.ts` (new) and its registration in `src/index.ts`
- `schema/plugin.json`: one boolean, default `true`
- `package.json`: the `@jupyterlab/mainmenu` dependency
- `docs/notebook-export-menu.md`: switch, plugin id, patched member, guard, source file, tests
- `README.md`: the tally line for the thirteenth patch
- `INTENT.md`: the thirteenth-patch amendment, as was done for the file delete trash fix

## Out of scope

- Fetching export formats at startup to fill the submenu before a notebook exists
- Changing any format label, the item order, or the export command
- Enabling or disabling the submenu from the active tab
- Other File menu entries or other core menu schemas

## Done when

- With no notebook open the File menu shows no export submenu and no empty divider pair
- With a notebook open the submenu and its two dividers show, and the entries work as in stock
- With the switch off the stock behaviour returns
- The Jest, Galata and functional suites are green
