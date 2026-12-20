# Table of contents visibility

Disables the table of contents icon while the active tab is not a file JupyterLab can list headings for. The icon stays in its position, and another panel replaces an open table of contents. This page documents the `toc-visibility` patch in `jupyterlab_core_patches_extension`, the sixteenth patch in the package. The patch is new, written for this extension against the installed JupyterLab 4.6 behaviour; it is not a port of a published package.

- **Switch** - `jupyterlab_toc_visibility_fix`, boolean, default `true`; a change applies on the next page reload
- **Plugin id** - `@stellarshenson/jupyterlab-core-patches-extension:toc-visibility`
- **Patched members** - the `isEnabled` method of the application command registry; the `className` of the `table-of-contents` panel title; the `currentTitle` value and the `handleEvent` method of the two side tab bars; the `createTabARIA` method of the renderer object the tab bars share; the `dehydrate` method of the two private side bar handlers of the lab shell; no prototype member is wrapped
- **Guard** - the command registry key `__tocVisibilityFixPatched` records an installed patch, so a second install returns `false` before it changes anything
- **Stylesheet** - `style/toc-visibility.css`; every selector is scoped to the class `jp-core-patches-toc-disabled`
- **Source** - none; the patch is new, written for this extension against the installed core, not a port
- **Jest test** - `src/__tests__/toc-visibility.spec.ts`
- **Galata test** - `ui-tests/tests/toc-visibility.spec.ts`

## Behaviour

Stock JupyterLab adds the table of contents panel once at startup, with no condition. On a terminal, a web page or the launcher the panel shows only `No Headings`.

- **Activation** - reads the switch through `isPatchEnabled` and returns before any change when the switch is off; with the switch on it logs the activation and calls `installTocVisibilityFix` after `app.restored`
- **Eligible tab** - `ITableOfContentsTracker.get(shell.currentWidget)` returns a model. Stock providers cover notebooks, the Markdown preview, and Markdown, LaTeX and Python files in the editor; a provider registered by another extension also counts
- **Evaluation** - once at install and on every `ILabShell.currentChanged`; the plugin requires the stock tracker, so its handler runs after the stock handler that creates the model
- **Icon** - while the active tab is not eligible, the panel title carries the class `jp-core-patches-toc-disabled` and the tab has `aria-disabled="true"`; both are removed on an eligible tab, and other classes of the title stay. The icon keeps its position, so no sidebar icon moves
- **Look** - the stylesheet sets the icon and its label to `opacity: 0.4`, the value JupyterLab uses for a disabled toolbar button, sets `cursor: default` and keeps the background unchanged under the mouse pointer
- **Accessibility attribute** - the wrapped `createTabARIA` adds `aria-disabled` to every title that carries the class, so the attribute stays when Lumino renders the tab bar again and when the panel moves to the other sidebar
- **Press and keys** - the wrapped `handleEvent` does not pass a left or middle press, `Enter` or `Space` on the disabled tab to Lumino. It prevents the default action of `pointerdown`, so keyboard focus stays in the active tab. A right press, the context menu and the arrow keys stay stock, and the arrow keys can reach the disabled tab
- **Open panel** - the first other panel of the same sidebar replaces the open table of contents, and the sidebar collapses when there is no other panel. The table of contents returns on the next eligible tab, unless the user chose another panel or collapsed the sidebar. While the panel is replaced, the wrapped `dehydrate` names the table of contents as the open panel in the saved layout. After a page reload the patch replaces the panel again, and it returns on the next eligible tab
- **Keyboard focus** - stays in the active tab, because the patch sets `currentTitle` on the side tab bar and never calls `shell.activateById`
- **Commands** - while the icon is disabled, `commands.isEnabled` returns `false` for `toc:show-panel`, and for `application:toggle-sidebar-widget` when its `side` and `index` arguments name the table of contents. This disables the View menu entry, `Ctrl+Shift+K` and the `Alt+number` of the panel; every other command id and index keeps the stock result
- **Other routes to the panel** - `Ctrl+B` and other extensions can select the disabled tab; the patch then selects the previous panel, or the first other panel when the sidebar was collapsed
- **Order** - the panel stays attached, so the sidebar order, also in the saved layout, and the `Alt+number` positions stay stock

## Limits

- A file renamed to another type keeps its state until the next tab switch, because stock JupyterLab evaluates it only then
- When the table of contents is the only panel of its sidebar, the sidebar collapses on a tab that is not eligible and the saved layout holds no width for it, as for a sidebar the user collapsed; after a page reload the panel returns at its minimum width
- The two side tab bars are reached through the private `_leftHandler` and `_rightHandler` members of the lab shell; when a later JupyterLab removes one, or its `sideBar` or `dehydrate` member, the patch installs nothing and stock behaviour stays

## Members

| Member                    | Kind              | Purpose                                                                                        |
| ------------------------- | ----------------- | ---------------------------------------------------------------------------------------------- |
| `default`                 | plugin            | Registers the patch under its plugin id, reads the switch and installs the patch after restore |
| `PATCH_MARKER`            | exported constant | Command registry key `__tocVisibilityFixPatched` that prevents a second install                |
| `SWITCH_KEY`              | exported constant | The settings schema key the gate reads                                                         |
| `TOC_PANEL_ID`            | exported constant | `table-of-contents`, the id of the core panel                                                  |
| `TOC_COMMAND_ID`          | exported constant | `toc:show-panel`, the core command that is disabled while the icon is disabled                 |
| `TOGGLE_COMMAND_ID`       | exported constant | `application:toggle-sidebar-widget`, the core command behind `Alt+number`                      |
| `DISABLED_CLASS`          | exported constant | `jp-core-patches-toc-disabled`, the class on the panel title while the icon is disabled        |
| `installTocVisibilityFix` | exported function | Installs the handlers and wrappers once and returns whether it installed them                  |

## Removal

- `src/fixes/toc-visibility.ts` - delete the module
- `style/toc-visibility.css` - delete the stylesheet
- `style/index.css` - delete the `toc-visibility.css` import on line 3
- `style/index.js` - delete the `toc-visibility.css` import on line 3
- `src/index.ts` - delete the `tocVisibility` import on line 21 and its entry on line 75; change `sixteen` back to `fifteen` on line 31
- `schema/plugin.json` - delete the `jupyterlab_toc_visibility_fix` property on lines 90-95
- `package.json` - change `sixteen` back to `fifteen` in the description on line 4
- `README.md` - change `sixteen` back to `fifteen` on line 11 and delete the Table of contents visibility row on line 43
- `jupyterlab_core_patches_extension/tests/test_extension.py` - delete the `jupyterlab_toc_visibility_fix` entry in `PATCH_KEYS` on line 22
- `ui-tests/tests/activation.spec.ts` - delete the `jupyterlab_toc_visibility_fix` entry in `PATCH_KEYS` on line 18
- `docs/toc-visibility.md` - delete the page
- `src/__tests__/toc-visibility.spec.ts` - delete the spec
- `ui-tests/tests/toc-visibility.spec.ts` - delete the spec
- No dependency was added, so no dependency or lockfile line is removed
