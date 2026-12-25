# jupyterlab_core_patches_extension

[![GitHub Actions](https://github.com/stellarshenson/jupyterlab_core_patches_extension/actions/workflows/build.yml/badge.svg)](https://github.com/stellarshenson/jupyterlab_core_patches_extension/actions/workflows/build.yml)
[![npm version](https://img.shields.io/npm/v/@stellarshenson/jupyterlab-core-patches-extension.svg)](https://www.npmjs.com/package/@stellarshenson/jupyterlab-core-patches-extension)
[![PyPI version](https://img.shields.io/pypi/v/jupyterlab-core-patches-extension.svg)](https://pypi.org/project/jupyterlab-core-patches-extension/)
[![Total PyPI downloads](https://static.pepy.tech/badge/jupyterlab-core-patches-extension)](https://pepy.tech/project/jupyterlab-core-patches-extension)
[![JupyterLab 4](https://img.shields.io/badge/JupyterLab-4-orange.svg)](https://jupyterlab.readthedocs.io/en/stable/)
[![Brought To You By KOLOMOLO](https://img.shields.io/badge/Brought%20To%20You%20By-KOLOMOLO-00ffff?style=flat)](https://kolomolo.com)
[![Donate PayPal](https://img.shields.io/badge/Donate-PayPal-blue?style=flat)](https://www.paypal.com/donate/?hosted_button_id=B4KPBJDLLXTSA)

One JupyterLab 4 extension carrying sixteen core patches for the file browser, file deletes, notebooks, Markdown, terminals and web tabs.

Every patch has one switch in Settings, all on by default. A switch change applies on the next page reload.

> [!WARNING]
> Uninstall the bundle and the ten discrete packages before installing this one. Removing the bundle alone leaves the ten packages in place, and with both installed every patch runs twice.

## Replace the bundle and the discrete packages

```bash
pip uninstall stellars_jupyterlab_fixes
pip uninstall jupyterlab_change_ui_font_size_fix jupyterlab_file_browser_column_width_fix jupyterlab_jump_to_definition_fix jupyterlab_markdown_switch_tab_scrolling_fix jupyterlab_markdown_syntax_rendering_fix jupyterlab_markdown_viewer_toc_fix jupyterlab_other_file_type_menu_fix jupyterlab_restore_terminals_fix jupyterlab_server_proxy_launcher_fix jupyterlab_terminal_cpr_escape_fix
```

## Features

| Patch                                                           | Problem                                                                                                                                                   | How it solves it                                                                                                                                                                                                                                                                          |
| --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [UI font size alignment](docs/change-ui-font-size.md)           | File browser icons keep a fixed width while the item text follows the UI font size, so the text is not centered against its icon                          | Adds the `jp-core-patches-change-ui-font-size` body class and scopes CSS that sizes the icon from the UI font size and centers the text against it                                                                                                                                        |
| [File browser column width](docs/file-browser-column-width.md)  | The file browser opens with collapsed columns after a saved 24 px layout or a sidebar resize                                                              | Wraps `DirListing.prototype._updateColumnSizes`, `_setColumnSize` and `_saveState` to replace a stale cached width and raise negative sizes to the column minimums                                                                                                                        |
| [File delete to trash](docs/file-delete-trash.md)               | A delete of a folder on another bind mount of the same disk copies it into the home trash, and the server answers no request until the copy ends          | Wraps `AsyncFileContentsManager.delete_file` to run the trash call in a worker thread and rename an item on another mount into that mount's `.Trash-<uid>` folder, and ships a `trash-put` command that does the same for command-line deletes                                            |
| [Iframe menu](docs/iframe-menu.md)                              | Right-clicking a page tab opens a lab context menu that stays open on a press or Escape inside the page iframe                                            | Forwards a press from the page tab iframe document to the iframe element and dispatches an Escape keydown on every open `.lm-Menu` node                                                                                                                                                   |
| [Jump to definition](docs/jump-to-definition.md)                | Jump to definition in a Python notebook misses a package installed only in the kernel environment                                                         | Re-registers `lsp:jump-to-definition` so a Python notebook runs a Jedi analysis in the kernel, guarded once per application                                                                                                                                                               |
| [Markdown tab scrolling](docs/markdown-switch-tab-scrolling.md) | A Markdown view loses its scroll position after a tab switch while its images load                                                                        | Connects to `ILabShell.currentChanged` to record the scroll position and restore it every 100 ms until the images settle                                                                                                                                                                  |
| [Markdown syntax rendering](docs/markdown-syntax-rendering.md)  | Rendered Markdown fenced code blocks show no syntax colours until a CodeMirror editor opens                                                               | Reads the rules from `jupyterHighlightStyle.module.getRules()` and injects them into one style element with a fixed id                                                                                                                                                                    |
| [Markdown viewer TOC](docs/markdown-viewer-toc.md)              | A table-of-contents entry or in-document anchor link does not move the Markdown Viewer to its heading                                                     | Wraps the renderer and viewer `setFragment` methods to resolve the anchor through `data-jupyter-id` and connects the TOC model to the heading elements                                                                                                                                    |
| [Notebook export menu](docs/notebook-export-menu.md)            | With no notebook open, the File menu shows an enabled Save and Export Notebook As submenu that opens to nothing between two dividers                      | Sets the `isVisible` flag of the submenu and of its two neighbouring separators from the notebook tracker size, so all three show only while a notebook exists                                                                                                                            |
| [Other file type menu](docs/other-file-type-menu.md)            | The context menu on a file with no registered type repeats the previous widget's commands, and a file type with no mime types breaks the LSP context menu | Activates the right-clicked editor through a capture-phase `contextmenu` listener and gives every file type without mime types `text/plain`                                                                                                                                               |
| [Reopen label](docs/reopen-label.md)                            | The tab context menu Reopen entry labels the last closed document with its full path, so a nested path stretches the menu across the window               | Wraps `commands.label` so `recentmenu:reopen-last` replaces its trailing path with the shortened file name, capped at 48 characters with a middle ellipsis                                                                                                                                |
| [Restore terminals](docs/restore-terminals.md)                  | After a server restart, a restored terminal starts at the server root instead of its last folder                                                          | Reports open terminal names to the server, which stores each folder and re-creates the saved terminals before a browser connects                                                                                                                                                          |
| [Server proxy launcher](docs/server-proxy-launcher.md)          | A server-proxy launcher in a custom category shows no icon, and `server-proxy:open` on an open tab ignores a new URL                                      | Fetches `/server-proxy/servers-info` once and wraps `app.commands.icon` to answer `server-proxy:open` from an icon cache; wraps `app.commands.execute` so a `reload: true` argument loads the new URL in the open tab                                                                     |
| [Terminal CPR escape](docs/terminal-cpr-escape.md)              | A terminal shows a scrambled TUI, raw escape text, a blank screen at first show or the wrong width, or keeps its last screen after a network drop         | Wraps `TermSocket.on_pty_read` and `TermSocket.open` to filter responses and replay queries, gives a hidden terminal its session's size before the replay, steps the PTY when a tab is shown or its connection returns, and reconnects a disconnected tab on page show, `online` or input |
| [Table of contents visibility](docs/toc-visibility.md)          | The table of contents icon opens a panel that shows only No Headings on a terminal, a web page or the launcher                                            | Disables the icon in its position while `ITableOfContentsTracker` has no model for the active tab, shows another panel in place of an open one, and wraps `commands.isEnabled` for the commands that open the panel                                                                       |
| [Web tab scrolling](docs/web-switch-tab-scrolling.md)           | An iframe tab shows the top of its document after a page reload, and after a tab switch when the shell setting `hiddenMode` is `display`                  | Records the frame scroll while it is visible, restores it on activation and frame load, and keeps it in sessionStorage for a page reload                                                                                                                                                  |

## Why one extension

This extension replaces the `stellars_jupyterlab_fixes` metapackage, which installed the same ten patches as ten discrete extensions. One extension loads one bundle in the browser instead of ten, and needs one release per JupyterLab change instead of ten.

```mermaid
%%{init: {'themeVariables': {'fontSize': '8px'}, 'themeCSS': '.cluster-label span, .cluster-label text, .edgeLabel span {color:var(--jp-ui-font-color1, var(--vscode-editor-foreground, var(--fgColor-default, #1f2937))); fill:var(--jp-ui-font-color1, var(--vscode-editor-foreground, var(--fgColor-default, #1f2937)))} @media (prefers-color-scheme: dark){.cluster-label span, .cluster-label text, .edgeLabel span {color:var(--jp-ui-font-color1, var(--vscode-editor-foreground, var(--fgColor-default, #e5e7eb))); fill:var(--jp-ui-font-color1, var(--vscode-editor-foreground, var(--fgColor-default, #e5e7eb)))}}'}}%%
flowchart LR
    subgraph OLD["Before - ten discrete extensions"]
        direction TB
        META[stellars_jupyterlab_fixes<br/>metapackage]:::infra
        TEN[10 discrete extensions<br/>10 labextension entries<br/>10 Extension Manager rows]:::ui
        SCH[3 settings schemas<br/>7 extensions read no settings]:::ui
        BUN[each its own federated bundle<br/>10 bundle loads per page]:::ui
        META --> TEN
        TEN --> SCH
        TEN --> BUN
    end
    subgraph NEW["After - one extension"]
        direction TB
        ONE[1 extension<br/>1 labextension entry<br/>1 settings schema<br/>1 Extension Manager row<br/>1 federated bundle<br/>1 release per JupyterLab change]:::ui
        PLUG[11 patch plugins<br/>1 switch each<br/>plugin ids under the package name]:::ui
        ONE --> PLUG
    end
    TEN --> ONE
    ONE --> GAIN[1 labextension bundle, 1 settings load<br/>and 1 release replace<br/>10 bundles, 3 settings loads and 10 releases]:::done
    classDef infra stroke:#6b7280,stroke-width:2px
    classDef ui stroke:#0284c7,stroke-width:2px
    classDef done stroke:#10b981,stroke-width:2px
    style OLD fill:none,stroke:#6b7280,stroke-width:3px
    style NEW fill:none,stroke:#6b7280,stroke-width:3px
```

The diagram shows ten discrete extensions consolidating into one extension: one labextension bundle and one settings load replace ten bundles and three settings loads, and one release per JupyterLab change replaces ten.

## Installation

Requires JupyterLab 4.7.0 or later.

```bash
pip install jupyterlab_core_patches_extension
```

## Uninstall

```bash
pip uninstall jupyterlab_core_patches_extension
```
