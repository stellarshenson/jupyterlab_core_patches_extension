# Reopen label

Shortens the tab context menu Reopen entry to the file name so a nested path does not stretch the menu. This page documents the `reopen-label` patch in `jupyterlab_core_patches_extension`, the fifteenth patch in the package. The patch is new, written for this extension against the installed JupyterLab 4.6 behaviour; it is not a port of a published package.

- **Switch** - `jupyterlab_reopen_label_fix`, boolean, default `true`; a change applies on the next page reload
- **Plugin id** - `@stellarshenson/jupyterlab-core-patches-extension:reopen-label`
- **Patched member** - the `label` method of the application command registry, wrapped for the `recentmenu:reopen-last` command; no prototype member is wrapped
- **Guard** - the command registry key `__reopenLabelFixPatched` records an installed wrapper, so a second install returns `false` before it wraps `commands.label` again
- **Source** - none; the patch is new, written for this extension against the installed core, not a port
- **Jest test** - `src/__tests__/reopen-label.spec.ts`
- **Galata test** - `ui-tests/tests/reopen-label.spec.ts`

## Behaviour

- **Activation** - reads the switch through `isPatchEnabled` and returns before installing any wrapper when the switch is off; with the switch on it logs the activation and calls `installReopenLabelFix`
- **Wrapper** - binds the stock `commands.label`, replaces it with a wrapper that calls the original label first, and passes every call through unchanged except `recentmenu:reopen-last`
- **Prefix** - the original label keeps the translated `Reopen %1` prefix, and the no-recents label `Reopen Closed Document` returns unchanged because no closed path exists
- **Replacement** - when `recentsManager.recentlyClosed[0].path` is a non-empty string and the original label ends with that exact path, the wrapper replaces only the trailing path with `shortenReopenLabel(path)`
- **Fallbacks** - another command id, an empty recents list, a missing recents manager, a missing or non-string path, an empty file name, or a label that does not end with the path returns the original label unchanged
- **Shortening** - `PathExt.basename` takes the last path segment only; a name of at most 48 characters is returned whole; a longer name becomes the first `ceil((48 - 1) / 2) = 24` characters, an ellipsis `…` and the last `floor((48 - 1) / 2) = 23` characters, exactly 48 in total, with the extension kept in the tail; a path-less name shortens by the same rule, and the result never contains `/`
- **Rendering** - the Lumino `MenuItem.label` getter calls `commands.label(this.command, this.args)` on every render, and `Menu.open` re-renders its items, so the wrapped registry method reaches the tab context menu without a refresh call

## Limits

- The stock label's translated prefix is kept because the wrapper edits only the trailing path
- A recents entry whose path does not match the stock label tail keeps the stock label, for example a translation that reorders `%1` or appends punctuation
- A later JupyterLab that changes the command id or label wording leaves stock behaviour, because the wrapper checks the id and the tail
- The wrapper is registry-wide: every surface that asks for the `recentmenu:reopen-last` label, including the File > Open Recent submenu, sees the shortened file name
- Length counts Unicode code points, so an astral character in a file name counts as one and is never split; a combining sequence can still be split at the ellipsis
- An already-open menu keeps its rendered label until the next render; closing a document does not happen while its tab menu is open

## Members

| Member                  | Kind              | Purpose                                                                            |
| ----------------------- | ----------------- | ---------------------------------------------------------------------------------- |
| `default`               | plugin            | Registers the patch under its plugin id, reads the switch and installs the wrapper |
| `PATCH_MARKER`          | exported constant | Command registry key `__reopenLabelFixPatched` that prevents a second wrapper      |
| `SWITCH_KEY`            | exported constant | The settings schema key the gate reads                                             |
| `REOPEN_COMMAND_ID`     | exported constant | `recentmenu:reopen-last`, the core command whose label is shortened                |
| `MAX_NAME_LENGTH`       | exported constant | The 48-character cap on the displayed file name                                    |
| `shortenReopenLabel`    | exported function | Returns the file name only, middle-shortened past 48 characters                    |
| `installReopenLabelFix` | exported function | Wraps `commands.label` once and returns whether it installed the wrapper           |

## Removal

- `src/fixes/reopen-label.ts` - delete the module
- `src/index.ts` - delete the `reopenLabel` import on line 17 and its entry on line 70; change `fifteen` back to `fourteen` on line 30
- `schema/plugin.json` - delete the `jupyterlab_reopen_label_fix` property on lines 66-71
- `package.json` - change `fifteen` back to `fourteen` in the description on line 4
- `README.md` - change `fifteen` back to `fourteen` on line 11 and delete the Reopen label row on line 39
- `jupyterlab_core_patches_extension/tests/test_extension.py` - delete the `jupyterlab_reopen_label_fix` entry in `PATCH_KEYS` on line 18
- `ui-tests/tests/activation.spec.ts` - delete the `jupyterlab_reopen_label_fix` entry in `PATCH_KEYS` on line 14
- `docs/reopen-label.md` - delete the page
- `src/__tests__/reopen-label.spec.ts` - delete the spec
- `ui-tests/tests/reopen-label.spec.ts` - delete the spec
- No dependency was added, so no dependency or lockfile line is removed
