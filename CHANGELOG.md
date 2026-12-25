# Changelog

<!-- <START NEW CHANGELOG ENTRY> -->

## [1.0.51] - 2026-12-25

### Changed

- After a page reload at an unchanged size, a terminal whose whole output is still held by the server is no longer resized for a repaint, so the shell lines above a program such as Claude Code stay; `docs/terminal-cpr-escape.md` states the remaining limits, among them that a tab switch without a reload can still erase such lines

### Fixed

- A terminal in a background tab no longer shows scrambled text after a page reload until its border is dragged: it takes the rows and columns of its running session before it reads the earlier output, instead of 80 columns by 24 rows
- The one-column repaint step on a show or a reconnect keeps its full 120 ms; before, a repeated size message ended it after a few milliseconds, so the program could miss it and not redraw
- The browser tests of the web tab scrolling and the file browser column width patches no longer fail at random when JupyterLab saves the workspace first

## [1.0.50] - 2026-12-24

### Changed

- The minimum JupyterLab version is now 4.7.0, before it was 4.6; the sixteen patches and their switches behave as in 1.0.48
- `docs/web-switch-tab-scrolling.md` states what the web tab scrolling patch does in each JupyterLab hidden mode: JupyterLab 4.7 hides an inactive tab with `contentVisibility` by default, which keeps the scroll position on a tab switch, and the patch is still needed to keep it after a page reload
- Upgrade to extension template v4.7.0

### Fixed

- The browser tests of the web tab scrolling patch set the hidden mode they check, so they pass on JupyterLab 4.7

## [1.0.48] - 2026-12-20

### Added

- A sixteenth core patch disables the table of contents icon in its place while the active tab has nothing to list (a terminal, a web page, the launcher or no open tab), so no sidebar icon moves and a click, `Enter`, `Space` or a shortcut does not open an empty panel; an open panel is replaced by the first other panel of that sidebar at the same width and returns on the next eligible tab, also after a page reload; the new `jupyterlab_toc_visibility_fix` switch, default true, turns it off, and the patch is one module and one stylesheet with the removal steps in `docs/toc-visibility.md`

### Changed

- The README, the package and plugin descriptions and the switch census list sixteen patches
- `make install` reinstalls only the built wheel and adds only missing runtime dependencies, so local builds of sibling extensions stay installed (Makefile 1.50)

### Fixed

- The browser test of the other file type menu patch no longer fails at random on a busy machine: it waits until both editors are visible and loads the page without a file in its address

## [1.0.47] - 2026-12-16

### Added

- A fifteenth core patch shortens the tab context menu Reopen entry (`recentmenu:reopen-last`) to the last closed document's file name, middle-shortened with an ellipsis to 48 Unicode code points, so a nested workspace path no longer stretches the menu; the new `jupyterlab_reopen_label_fix` switch, default true, turns it off, stock behaviour returns when the switch is off or the label does not end with the recent path, and the patch is one module with the removal steps in `docs/reopen-label.md`

### Changed

- The README, the package and plugin descriptions and the switch census list fifteen patches

## [1.0.46] - 2026-12-16

### Added

- A fourteenth core patch closes the lab tab context menu when you press inside a `workspace-page:open` or `server-proxy:open` page tab or press Escape with focus in the page, while the page still receives its own press; the new `jupyterlab_iframe_menu_fix` switch, default true, turns it off, a cross-origin or opaque-sandbox frame is skipped, and the patch is one module with the removal steps in `docs/iframe-menu.md`

### Changed

- The README, the package and plugin descriptions and the switch census list fourteen patches

## [1.0.45] - 2026-12-03

### Added

- A thirteenth core patch hides the `Save and Export Notebook As` submenu and its two adjacent dividers in the File menu while no notebook is open, shows them from the first notebook, and leaves stock behaviour when `jupyterlab_notebook_export_menu_fix` is off or a later JupyterLab drops the submenu; the patch is one module with a documented removal list

### Changed

- `package.json` declares `@jupyterlab/mainmenu` and both lockfiles carry it

## [1.0.44] - 2026-11-22

### Changed

- The server-proxy-launcher reload wrapper resolves `args.url` against one `ServerConnection.ISettings` stored at install and read as `settings.baseUrl` at each call, instead of `PageConfig.getBaseUrl`, which removes the `jupyter/no-pageconfig-base-url` lint warning; the resolved URL is unchanged
- `.prettierignore` ignores the generated `graphify-out` directory, so the release lint checks source files only

## [1.0.42] - 2026-11-22

### Added

- A tracked terminal repaints at its fitted size when its tab is shown and when its websocket reconnects after a drop: a show posts `terminal.fit()` and the next forwarded `set_size` is stepped one column narrower and back, a reconnect steps the last recorded size, the first connection of a session is not stepped, and the hold's first-show writes stay unfiltered so a session still connecting queues them

### Changed

- The terminal-session module drops the test-only exports `holdUntilOpened` and `reconnectOnTyping` and the private `typing` flag; the hold, stdin, already-open and typing Jest cases drive the plugin's `widgetAdded` path, so only the registration path reaches the wrapper; the terminal doc's Members table loses the two rows

## [1.0.39] - 2026-11-22

### Added

- A `reload` argument for `server-proxy:open`: with `reload: true` and the `id` of a tab already open, the tab's frame loads the new `url`, resolved against the base URL, and the tab is activated; one tab stays open and the lab page does not reload. A call without `reload`, a call for a tab that is not open, and every call with the `jupyterlab_server_proxy_launcher_fix` switch off run stock `server-proxy:open` unchanged

### Changed

- The `jupyterlab_server_proxy_launcher_fix` switch title and description, and the plugin description, name both the launcher icons and the reload argument; `docs/server-proxy-launcher.md` and the README row describe the reload argument, the wrapped `commands.execute` method and the open-tab lookup by `id`

## [1.0.38] - 2026-11-18

### Added

- A `trash-put` console script from `[project.scripts]`: a file deleted on a mount other than the home trash's is renamed into `<mount>/.Trash-<uid>` with its `.trashinfo`, so a workspace delete neither copies into the home trash nor stalls; a same-mount path, an option, a dot spelling, a missing path and an unusable mount trash pass unchanged to `/usr/bin/trash-put` with its exit code; the environment bin precedes `/usr/bin` on the lab PATH; the script ships with `--help` and its agent skill in the wheel

### Changed

- `docs/file-delete-trash.md` states in its Limits that a stock `trash-put` delete lands in the home trash at `~/.local/share/Trash` under the freedesktop spec because the bind mounts report one device, while this patch covers the contents-manager path the file browser uses, which lands in `<mount>/.Trash-<uid>`; the trackers record `DEF-PATCH-9-TRASH-ROUTING` rejected as by design and the 2026-11-18 one-delete verification on `ACC-PATCH-34-MOUNT-TRASH`

## [1.0.37] - 2026-11-16

### Fixed

- A terminal tab that JupyterLab stopped retrying after 7 failed reconnects, after a laptop sleep or a network drop, no longer keeps its last screen and drops typed text: the terminal CPR escape patch reconnects it when the page is shown again, when the browser is back online, or when you type into it, and the text typed while it was disconnected is sent after the reconnect. The `jupyterlab_terminal_cpr_escape_fix` switch covers it; no setting is added
- The file-delete Galata test finds the Move to Trash button by its label, so it passes when the advanced file browser extension replaces the delete dialog

### Changed

- The terminal CPR escape and restore terminals patches act on terminal sessions through one shared frontend module (one handler per page, one `send` wrapper per terminal session, one owner of the terminal page listeners and timers) and one server helper for the shell names and the `/proc` readers; both switches and every settings key stay as they were

## [1.0.32] - 2026-11-14

### Fixed

- The release lint step no longer rewrites `src/__tests__/` to `src/**tests**/` in the acceptance-criteria tracker: `.prettierignore` excludes `docs/acc-crit*.md`, `docs/defects*.md` and `docs/pm-hand-edits.md`, which `pm-tools check` validates; the six damaged tracker lines read their written text again

## [1.0.31] - 2026-11-13

### Added

- A file-browser delete no longer stops the server from answering: the new `jupyterlab_file_delete_trash_fix` switch, on by default, runs the trash call in a worker thread under one lock and renames an item on another mount into that mount's `.Trash-<uid>` folder instead of copying it into the home trash
- When the mount trash cannot be found or created, the delete falls back to the stock `send2trash`; a failed rename answers 400 and moves nothing

### Changed

- The README, the plugin description and the schema list twelve patches
- The local Makefile follows the reference 1.49: `make publish` installs before it tests

## [1.0.28] - 2026-11-13

### Changed

- Skip the PayPal link in the link check

### Fixed

- Read the server-side switches from the folder JupyterLab writes
- Keep the execution count on a jump and release the scroll guard on a failed image

## [1.0.24] - 2026-11-11

### Fixed

- A closed terminal WebSocket no longer stops output delivery to the remaining clients: the CPR wrapper contains WebSocketClosedError from the original on_pty_read handler so terminado's client loop continues; the switch-off path keeps stock behaviour
- Four pytest tests cover the guard: a closed client is skipped, other errors still propagate, the switch-off path is unchanged, and all-closed clients raise nothing

## [1.0.23] - 2026-11-06

### Changed

- No code change since 1.0.22: this release publishes the same web tab scroll patch and terminal-CPR repair with the changelog and journal committed

## [1.0.22] - 2026-11-06

### Added

- A web tab keeps its scroll position across a tab switch, a frame refresh and a page reload; the new `jupyterlab_web_switch_tab_scrolling_fix` switch, on by default, records the visible offset, restores it on reselect, on the frame load and from a per-widget hide snapshot, and keeps it per URL in sessionStorage for a page reload; same-origin frames only
- The ui-tests suite runs headed under xvfb with full Chromium in CI, because only a headed browser resets the frame scroll this patch restores

### Changed

- The README, the plugin description and the schema list eleven patches

## [1.0.21] - 2026-11-03

### Fixed

- A terminal whose session was not running when the page loaded, such as one the page starts new, gets its fitted size at its first show without the one-column repaint step
- The server no longer steps a terminal session on its first attach; every later attach, the reattach after a page reload included, keeps the step, so the first command a new session runs, such as one a session bookmark sends, reads the full width

## [1.0.18] - 2026-10-31

### Changed

- Require Python 3.12

## [1.0.17] - 2026-10-31

### Changed

- Apply the template files and packages the upgrade left out

## [1.0.14] - 2026-10-30

### Changed

- No code change since 1.0.13: this release commits the bubblewrap sandbox verification of the terminal-CPR repair - vim drawn at 24x80 and repainted after a resize, a restored background terminal repainted at the fitted width, and the five response forms kept off the screen

## [1.0.13] - 2026-10-30

### Changed

- No code change since 1.0.12: this release publishes the same terminal-CPR repair with the changelog, README row and journal committed

## [1.0.12] - 2026-10-30

### Changed

- The terminal-CPR patch no longer clears the screen before replaying a session buffer or reconnects the xterm at a terminal's first show; it holds the size until the xterm opens, then steps the PTY one column narrower and back once so the running program repaints at the fitted size
- The response filter also removes the DSR answer, the XTWINOPS size reports, DECRQSS replies, kitty keyboard reports and the private CPR form, and a replay strips every query when one shell alone sits at the prompt

### Fixed

- Terminals running Claude Code and other full-screen programs no longer show a scrambled TUI, raw escape text, a blank or half screen at first show, or the wrong width

## [1.0.11] - 2026-10-30

### Changed

- Both lockfiles resolve every `@jupyterlab` package to one version, 4.6.5 on the 4.x line and apputils 4.7.5; `package.json`, its ranges and its resolutions are unchanged, so an install from either lockfile gets the same tree

### Fixed

- ESLint reports zero findings: twelve real warnings fixed (unused catch bindings, a leaked markdown TOC renderer, `describedBy` missing on two commands, three untranslated command strings) and the plugin-id rule scoped off for the patch plugins, which keep the old package names as their ids by design

## [1.0.10] - 2026-10-30

### Changed

- The README opens on the ten core patches and the problems they solve; the Features table names each patch's symptom and the mechanism that fixes it, taken from each patch's page
- The consolidation diagram moves out of the opening into a `## Why one extension` section after the Features table, with no edge labels because Mermaid draws them on a fixed pale box that fails in JupyterLab Dark

## [1.0.9] - 2026-10-30

### Changed

- The labextension and npm package take the scoped name `@stellarshenson/jupyterlab-core-patches-extension`, so the settings id is `@stellarshenson/jupyterlab-core-patches-extension:plugin`; the Python distribution, the import package and the ten patch plugin ids keep their names
- The wheel and the pip install command are unchanged, `jupyterlab_core_patches_extension`; npm consumers install the scoped package, because the labextension directory must equal the bundle package.json name

### Fixed

- Settings load on JupyterLab 4.6.5, whose client setting registry rejects a settings id whose scheme part holds an underscore; before the rename every patch switch fell back to its default and startup logged a settings failure

## [0.9.7] - 2026-10-29

First published release.

### Added

- One JupyterLab 4 labextension carrying ten core patches, each behind one boolean settings switch, default on; a false switch returns before any patch runs
- One settings schema, with the old package names kept as the ten plugin ids, so the package replaces `stellars_jupyterlab_fixes` and the ten discrete packages directly
- A Python server package with the shared settings reader, the extension routes and the three server-side patches: jump to definition, restore terminals and the terminal CPR escape

### Fixed

- Jump to definition no longer lets `String.replace` expand dollar patterns in a notebook cell before the source reaches Jedi
- Markdown viewer anchors resolve a percent-encoded fragment to a heading with a non-ASCII character, and a heading whose id holds a literal percent escape still matches its literal fragment

<!-- <END NEW CHANGELOG ENTRY> -->
