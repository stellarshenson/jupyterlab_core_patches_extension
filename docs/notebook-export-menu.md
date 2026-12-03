# Notebook export menu

Hides the enabled empty `Save and Export Notebook As` submenu and its two dividers in the File menu while no notebook is open. This page documents the `notebook-export-menu` patch in `jupyterlab_core_patches_extension`, the thirteenth patch in the package. The patch is new, written for this extension against the installed core schema; it is not a port of a published package.

- **Switch** - `jupyterlab_notebook_export_menu_fix`, boolean, default `true`; a change applies on the next page reload
- **Plugin id** - `@stellarshenson/jupyterlab-core-patches-extension:notebook-export-menu`
- **Patched member** - the `isVisible` property of the three File menu items around the `jp-mainmenu-file-notebookexport` submenu: the submenu and the two separators next to it
- **Guard** - the window key `__jp_notebook_export_menu_fix__` records an active patch, so a second activation returns before it connects another set of handlers
- **Source** - none; the patch is new, written for this extension against the installed core schema, not a port
- **Jest test** - `src/__tests__/notebook-export-menu.spec.ts`
- **Galata test** - `ui-tests/tests/notebook-export-menu.spec.ts`

## Behaviour

The core schema `jupyterlab/schemas/@jupyterlab/notebook-extension/export.json` contributes three items to `jp-mainmenu-file` at rank 10: a separator, the submenu `jp-mainmenu-file-notebookexport`, and a second separator. The submenu is filled lazily from the first notebook and is enabled and empty before that.

- **Activation** - reads the switch through `isPatchEnabled` and returns before any patch when the switch is off
- **Lookup** - finds the submenu by its id in `mainMenu.fileMenu.items`
- **Neighbours** - takes the item before and the item after the submenu and changes each only when its type is `separator`, because core gives the separators no id
- **Visibility** - sets `isVisible` on the three items from `notebookTracker.size > 0`
- **Write** - `Object.defineProperty` defines an own data property, because `MenuItem.isVisible` is a prototype getter with no setter and a plain assignment throws
- **Refresh** - calls `fileMenu.update()` once per update, so an open File menu re-renders
- **Triggers** - runs once at activation, on every `widgetAdded`, and one microtask after a tracked panel is disposed, when the tracker has dropped it; `currentChanged` is not connected, so switching tabs does not touch the menu
- **Activation scan** - watches the disposed signal of every panel already in the tracker, guarded by a `WeakSet` so a panel is watched once

## Limits

- Menu contents do not change on a tab switch; the File menu follows the notebook tracker size, never the active tab
- A later JupyterLab that renames or drops the submenu leaves stock behaviour: the lookup finds nothing and the update returns without a write or an error

## Members

| Member                     | Kind              | Purpose                                                                                    |
| -------------------------- | ----------------- | ------------------------------------------------------------------------------------------ |
| `default`                  | plugin            | Registers the patch under its plugin id, reads the switch and connects the update triggers |
| `PATCH_MARKER`             | exported constant | Window key `__jp_notebook_export_menu_fix__` that makes a second activation a no-op        |
| `SWITCH_KEY`               | exported constant | The settings schema key the gate reads                                                     |
| `EXPORT_SUBMENU_ID`        | exported constant | `jp-mainmenu-file-notebookexport`, the core export submenu id                              |
| `updateNotebookExportMenu` | exported function | Sets the three `isVisible` flags from the tracker size and refreshes the File menu         |

## Removal

- `src/fixes/notebook-export-menu.ts` - delete the module
- `src/index.ts` - delete the `notebookExportMenu` import on line 14 and its entry on line 65; change `thirteen` back to `twelve` on line 28
- `schema/plugin.json` - delete the `jupyterlab_notebook_export_menu_fix` property on lines 48-53
- `package.json` - change `thirteen` back to `twelve` in the description on line 4, and delete `@jupyterlab/mainmenu` from dependencies on line 68 if no other patch imports it; run `make install` to regenerate `yarn.lock` and `npm install --package-lock-only --ignore-scripts` to regenerate `package-lock.json`
- `README.md` - change `thirteen` back to `twelve` on line 11 and delete the Notebook export menu row on line 36
- `jupyterlab_core_patches_extension/tests/test_extension.py` - delete the `jupyterlab_notebook_export_menu_fix` entry in `PATCH_KEYS` on line 15
- `ui-tests/tests/activation.spec.ts` - delete the `jupyterlab_notebook_export_menu_fix` entry in `PATCH_KEYS` on line 11
- `docs/notebook-export-menu.md` - delete the page
- `src/__tests__/notebook-export-menu.spec.ts` - delete the spec
- `ui-tests/tests/notebook-export-menu.spec.ts` - delete the spec
