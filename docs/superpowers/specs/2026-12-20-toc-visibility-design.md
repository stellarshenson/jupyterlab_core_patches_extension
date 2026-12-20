# Table of contents visibility - design

Sixteenth core patch. The table of contents icon always keeps its place in the sidebar. It is enabled only while the active tab is a file JupyterLab can list headings for; otherwise it is disabled and the panel is not shown.

- **Defect** - `DEF-SIDE-12-TOC-ICON`
- **Criteria** - `ACC-PATCH-82-TOC-DISABLED` to `ACC-PATCH-89-TOC-CLICK`, eight in total
- **Status** - built, reviewed and installed on 2026-12-20. The first build hid the icon; the owner then asked for a disabled icon, so that no icon moves

## Intent

Stock JupyterLab 4.6.7 adds the panel once at startup, with no condition. On a terminal or a web page tab the panel shows only "No Headings".

- **Goal** - no panel and no usable icon while there is nothing to list
- **Goal** - no sidebar icon changes its position when the active tab changes
- **Non-goal** - disabling the icon for an eligible file that has no headings yet
- **Non-goal** - a setting that lists file types
- **Must not happen** - the patch moves keyboard focus out of the active tab, or changes the saved sidebar order

## Behaviour

- **Eligible** - `ITableOfContentsTracker.get(shell.currentWidget)` returns a model. Stock providers cover notebooks, the Markdown preview, and Markdown, LaTeX and Python files in the text editor. A provider registered by another extension also counts
- **Evaluated** - on `ILabShell.currentChanged`, and once after `app.restored`. The plugin requires the stock tracker, so its handlers run after the stock handlers that create the model
- **Disabled icon** - while the active tab is not eligible, the panel title carries a class of this package and the tab has `aria-disabled="true"`. The stylesheet dims the icon to the 0.4 opacity stock JupyterLab uses for a disabled toolbar button, and removes the hover look
- **Click and keyboard** - the side tab bar ignores a press on the disabled tab, and `Enter` and `Space` while the disabled tab has keyboard focus. The arrow keys stay stock and can reach the disabled tab, so a screen reader can read it. The context menu of the tab stays stock
- **Open panel** - the first other panel in the same sidebar replaces it. The panel returns on the next eligible tab, unless the user chose another panel or collapsed the sidebar
- **Page reload** - while the panel is replaced, the saved layout still names the table of contents as the open panel, as stock JupyterLab would save it. After a reload the patch replaces the panel again and returns it on the next eligible tab
- **Commands** - `commands.isEnabled` returns `false` for `toc:show-panel`, and for `application:toggle-sidebar-widget` when its side and index name the table of contents. This disables the View menu entry, `Ctrl+Shift+K` and the panel's own `Alt+number`
- **Other routes to the panel** - `Ctrl+B` on a collapsed sidebar, and a call from another extension, can select the disabled tab. A handler on the side tab bar selects the previous panel instead, or the first other panel when the sidebar was collapsed

## Approaches

| Approach                                   | Trade-off                                                                        | Verdict                    |
| ------------------------------------------ | -------------------------------------------------------------------------------- | -------------------------- |
| Disable the tab in place                   | No icon moves; needs a small stylesheet and a block on the press and on two keys | Chosen by the owner        |
| Hide the tab, keep the panel attached      | The icons below move on a tab switch; the arrow keys need handling               | Built first, then replaced |
| Remove the panel and add it back           | Loses a sidebar order the user set, and the saved layout omits the panel         | Rejected                   |
| CSS only, for example pointer-events: none | Lumino finds the pressed tab by coordinates, so the click still selects the tab  | Rejected                   |
| Eligible file in any open tab              | A web page tab still shows "No Headings" while a notebook is open in another tab | Rejected                   |

## Constraints

- **Private members** - `shell.activateById` moves focus into the sidebar, so the patch sets `currentTitle` on the side tab bar, reached through the private `_leftHandler` and `_rightHandler`. When either is missing in a later JupyterLab, the patch installs nothing and stock behaviour stays
- **Files** - `src/fixes/toc-visibility.ts` and `style/toc-visibility.css`, plugin id `@stellarshenson/jupyterlab-core-patches-extension:toc-visibility`
- **Switch** - `jupyterlab_toc_visibility_fix`, boolean, default `true`, applied on the next page reload
- **No new dependency** - `@jupyterlab/toc`, `@jupyterlab/application` and `@lumino/widgets` are already listed

## Limits

- A file renamed to another type keeps its state until the next tab switch, because stock JupyterLab evaluates it only then

## Tests

- **Jest** - `src/__tests__/toc-visibility.spec.ts`: eligibility, disabled state, press and keys, replace and return, user choice kept, command state, switch off, second activation
- **Galata** - `ui-tests/tests/toc-visibility.spec.ts`: one test for each of `TOC-DISABLED`, `TOC-CLICK`, `TOC-SHOW`, `TOC-PANEL`, `TOC-COMMAND` and `TOC-SWITCH`, with a real terminal and notebook

## Left to the builder

- Names of helpers and the form of the second-activation guard, following the existing patches
- How `aria-disabled` stays on the tab when Lumino renders the tab bar again
