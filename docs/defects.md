# Defects

Known defects of the core-patches extension, found in use or by reading `src/` and the Python package.

## Authors

- `@kj` Konrad Jelen

## Patches `PATCH`

Wrong behaviour of one of the eleven patches in ordinary use

- log: 2026-11-13T06:59:19Z @kj category created

- [x] `DEF-PATCH-1-JUMP-HISTORY` **Jump to definition raises the notebook execution count** - MEDIUM; each jump runs the Jedi code and a getcwd in the kernel with store_history on: the next cell number skips by 1 or 2 and the Jedi code lands in In[] and %history; fix: store_history false on both requestExecute calls; `src/fixes/jump-to-definition.ts`
  - evidence: store_history false on both requestExecute calls in src/fixes/jump-to-definition.ts; Jest 121, pytest 190, Galata 22 green on 2026-11-13
  - root-cause: 2026-11-13T07:08:49Z @kj requestExecute left store_history at its default true for the Jedi code and the getcwd call
  - repro: Python notebook, run a cell (In [1]), Ctrl+B on a symbol, run the cell again: it shows In [3] or In [4], not In [2]
  - test-tags: MANUAL
  - log: 2026-11-13T06:59:19Z @kj added
  - log: 2026-11-13T07:08:49Z @kj closed
- [-] `DEF-PATCH-2-TERM-POLL` **Terminal folders are reported every 15 s** - MINOR; each open page posts the terminal names every 15 s, also with no terminal open; the server reads every saved workspace file and walks /proc per terminal; `src/fixes/restore-terminals.ts`
  - repro: Open JupyterLab, watch the network tab: one POST jupyterlab-restore-terminals-fix/state every 15 s
  - test-tags: MANUAL
  - log: 2026-11-13T06:59:19Z @kj added
  - log: 2026-11-13T07:00:01Z @kj rejected: rejected: no event reports a cd, so the poll is the design; one small POST per 15 s, the /proc walk runs off the event loop
- [x] `DEF-PATCH-3-MD-IMAGE` **Markdown scroll guard holds 3 s on a failed image** - MEDIUM; Markdown view with an image that already failed holds its scroll 3 s after every tab switch: PageDown or a scrollbar drag in that time jumps back; cause: a complete image with naturalHeight 0 never counts as settled; fix: every complete image is settled and gets no listener; `src/fixes/markdown-switch-tab-scrolling.ts`
  - evidence: jest 'treats an image that failed before the activation as settled' passes; Jest 121, pytest 190, Galata 22 green on 2026-11-13
  - root-cause: 2026-11-13T07:08:49Z @kj settled test was img.complete with naturalHeight above 0; a failed image is complete with naturalHeight 0 and fires no further event
  - repro: Markdown preview with one broken image link, scroll down, switch tab away and back, press PageDown within 3 s: the view jumps back
  - test-tags: UNIT
  - log: 2026-11-13T06:59:27Z @kj added
  - log: 2026-11-13T07:08:49Z @kj closed
- [-] `DEF-PATCH-4-FILTER-COST` **Terminal output filter runs 18 regex passes per chunk** - MINOR; filter_terminal_responses runs 18 patterns over every pty chunk on the event loop: 4.1 ms per 64 KB measured; `jupyterlab_core_patches_extension/server/terminal_cpr_escape.py`
  - repro: cat a 100 MB text file in a terminal and time it with the patch switch on and off
  - test-tags: MANUAL
  - log: 2026-11-13T06:59:27Z @kj added
  - log: 2026-11-13T07:00:01Z @kj rejected: rejected: 4.1 ms per 64 KB is not seen in ordinary terminal use; one combined pattern would change the ported filter
- [x] `DEF-PATCH-5-SWITCHDIR` **Server halves read the switches from a folder JupyterLab does not write** - MAJOR; A user who turns off the restore-terminals switch, the terminal CPR escape switch or its redraw option still gets the server half of that patch, because the server reads the switch file under the Jupyter data folder while JupyterLab writes it under the config folder.
  - evidence: pytest jupyterlab_core_patches_extension/tests/test_settings.py::test_server_app_reads_the_folder_jupyterlab_writes passes: a real ServerApp reads the switch as false from the folder JupyterLab writes
  - repro: Set jupyterlab_restore_terminals_fix to false in Settings, restart the server: the saved terminals are still re-created
  - test-tags: UNIT
  - root-cause: 2026-11-13T07:38:14Z @kj settings.py _settings_path fell back to jupyter_data_dir()/lab/user-settings because ServerApp has no user_settings_dir attribute; JupyterLab stores user settings in LabApp.user_settings_dir (~/.jupyter/lab/user-settings)
  - log: 2026-11-13T07:38:14Z @kj added
  - log: 2026-11-13T07:38:34Z @kj closed
- [x] `DEF-PATCH-7-TERMINAL-INPUT` **Terminal 1 takes no typed input** - MAJOR; live lab Terminal 1 (pts/2, Claude Code in private/jupyterlab) shows no typed text; the program runs and its pty has 0 queued input bytes; cause unknown, the four terminal patches do not touch stdin; reproduce first
  - test-tags: UNIT, FUNCTIONAL
  - evidence: terminal CPR escape patch reconnects a tab JupyterLab gave up on, on page shown, online and typing; ACC-PATCH-44-RECONNECT-VISIBLE to ACC-PATCH-49-RECONNECT-DOCS closed; wf_c28fcb05-5a9 Jest 129, Galata 25/25 on 1.0.33; review wf_8bc58fd2-c0f SHIP
  - related: ACC-PATCH-44-RECONNECT-VISIBLE, ACC-PATCH-45-RECONNECT-ONLINE, ACC-PATCH-46-RECONNECT-TYPING, ACC-PATCH-47-RECONNECT-ONCE, ACC-PATCH-48-RECONNECT-SWITCH, ACC-PATCH-49-RECONNECT-DOCS
  - root-cause: 2026-11-16T09:57:34Z @kj likely cause: stock @jupyterlab/services 7.6.5 TerminalConnection stops after 7 failed reconnects (random delay 0 to 2^n-1 s), sets disconnected and never retries; send() queues stdin while not connected, so the tab keeps its last screen and typing appears to do nothing; evidence: no browser websocket for terminal 1 since 08:57 local, 0 browser requests 10:23-10:38, the 10:39 wake reconnected terminals 2 4 6 7 10 11 12 but not 1 or 5
  - repro: type into Terminal 1 of the live lab after the 2026-11-15 20:02 server start; nothing appears
  - log: 2026-11-16T09:50:27Z @kj added
  - log: 2026-11-16T09:57:34Z @kj root-cause recorded; reason: the cause needs the reconnect limit, the queue behaviour and the log evidence in one line
  - log: 2026-11-16T09:57:34Z @kj not a regression of DEF-free terminal delivery guard (1.0.24, ACC-PATCH-29 to 32): that guard keeps output flowing to attached clients; here no client is attached; guard present in the installed server file
  - log: 2026-11-16T09:57:40Z @kj correction of the previous line: read 'not a regression of the terminal delivery guard'; 'DEF-free' was a typing error
  - log: 2026-11-16T09:59:09Z @kj owner confirmed terminal 5 stuck too; terminal 5 was predicted from the log (no browser attach since 07:30 local, missing from the 10:39 reconnect), which supports the root cause
  - log: 2026-11-16T10:32:50Z @kj closed
  - log: 2026-11-16T10:32:58Z @kj edited test-tags added "UNIT, FUNCTIONAL"; evidence "terminal CPR escape patch reconnects a tab JupyterLab gave up on, on page shown, online and typing; ACC-PATCH-44 to 49 closed; wf_c28fcb05-5a9 Jest 129, Galata 25/25 on 1.0.33; review wf_8bc58fd2-c0f SHIP" -> "terminal CPR escape patch reconnects a tab JupyterLab gave up on, on page shown, online and typing; ACC-PATCH-44-RECONNECT-VISIBLE to ACC-PATCH-49-RECONNECT-DOCS closed; wf_c28fcb05-5a9 Jest 129, Galata 25/25 on 1.0.33; review wf_8bc58fd2-c0f SHIP"
- [x] `DEF-PATCH-8-TRASH-SPEC` **File delete Galata spec fails beside the advanced file browser 1.0.6** - MEDIUM; ui-tests/tests/file-delete-trash.spec.ts finds the confirm button as .jp-Dialog .jp-mod-warn and expects 'Move to Trash'; with jupyterlab_advanced_file_browser_extension 1.0.6 in /opt/conda the warn button is 'Delete Permanently', and its Move to Trash shows only on a mount it monitors, so the headed suite has 1 failure of 25
  - evidence: spec finds the confirm button by label 'Move to Trash', test config sets AdvancedFileBrowser.trash_on_all_volumes; verify wf_93caa560-119 6/6 (stock dialog still matches, config harmless without the extension); headed Galata 25/25 on 1.0.35; ponytail Ship
  - related: ACC-PATCH-40-BROWSER-DELETE
  - repro: make install, then the headed Galata suite through galata-bwrap.sh with jupyterlab_advanced_file_browser_extension 1.0.6 installed: file-delete-trash.spec.ts:84 received 'Delete Permanently'
  - test-tags: FUNCTIONAL
  - root-cause: 2026-11-16T11:41:56Z @kj the spec depends on the stock delete dialog layout; the advanced file browser 1.0.6, installed into /opt/conda at 2026-11-16 12:00:34 by another session, replaces that dialog in every lab that loads from /opt/conda, the Galata lab included
  - log: 2026-11-16T11:41:56Z @kj added; reason: the cause needs the selector, both extension behaviours and the failing count
  - log: 2026-11-16T11:57:01Z @kj closed
- [-] `DEF-PATCH-9-TRASH-ROUTING` **Workspace files deleted with trash-put land in the home trash** - MEDIUM; Workspace files deleted with the trash-put command land in ~/.local/share/Trash with an Original path under /home/lab/workspace; 20 such entries exist, latest 2026-11-18 15:28. A contents-API delete lands in /home/lab/workspace/.Trash-1000 (204). The lab log has no DELETE /api/contents before the test.
  - repro: trash-put a scratch file under /home/lab/workspace, then read ~/.local/share/Trash/info: Original is the workspace path. Create a second scratch file under /home/lab/workspace, delete it through the file browser: it appears in /home/lab/workspace/.Trash-1000/files, not the home trash. One-delete test 2026-11-18 (1.0.37, pid 457): contents-API delete 204, no home-trash entry.
  - test-tags: MANUAL
  - root-cause: 2026-11-18T17:15:24Z @kj trash-cli 0.23.11.10 writes the item to the home trash; the patch wraps AsyncFileContentsManager.delete_file only, so CLI deletes never reach it. Lab log: no DELETE /api/contents before the test, so the home-trash workspace entries were made outside the file browser.
  - log: 2026-11-18T17:15:24Z @kj added
  - log: 2026-11-18T17:18:58Z @kj rejected: by design: trash-put writes to the home trash under the freedesktop spec because the bind mounts report one device; the extension's file-browser path lands in the mount trash (one-delete test 2026-11-18); owner decision 2026-11-18
  - log: 2026-11-18T17:34:34Z @kj edited repro "trash-put a scratch file under /home/lab/workspace, then read ~/.local/share/Trash/info: Original is the workspace path. Delete the same file through the file browser: it appears in /home/lab/workspace/.Trash-1000/files, not the home trash. One-delete test 2026-11-18 (1.0.37, pid 457): contents-API delete 204, no home-trash entry." -> "trash-put a scratch file under /home/lab/workspace, then read ~/.local/share/Trash/info: Original is the workspace path. Create a second scratch file under /home/lab/workspace, delete it through the file browser: it appears in /home/lab/workspace/.Trash-1000/files, not the home trash. One-delete test 2026-11-18 (1.0.37, pid 457): contents-API delete 204, no home-trash entry."
- [x] `DEF-PATCH-15-TERM-REPAINT` **Restored terminal stays scrambled until resized** - MAJOR; after a page reload, a terminal first shown from a background tab can show words in a staircase and 80-column lines; only a real resize repairs it; seen on terminal 4, Claude Code, 143 columns, installed 1.0.47
  - evidence: ACC-PATCH-90-STEP-FULL to ACC-PATCH-94-SIZE-OFF met; make test Jest 239, pytest 250; full browser suite 42/42, logs/galata-terminal-repaint-last.log; review round 3 SHIP; not released
  - repro: run a full-screen program in a terminal, show another tab, reload the page, show the first terminal; probe in tmp/terminal-repaint-probe: 2 of 2 scrambled
  - test-tags: UNIT, FUNCTIONAL
  - root-cause: 2026-12-25T11:36:59Z @kj hidden xterm parses the replay at 80 columns; on show wrapSend calls terminal.fit(), so the widget sends the full size again 5 to 26 ms after the narrow step; the program misses the step and does not redraw
  - log: 2026-12-25T11:36:59Z @kj added
  - log: 2026-12-25T12:26:09Z @kj also seen on terminal 1 (cp-datascience), 143 columns, words 80 cells apart; page connected about 13:20 local, after the 12:51 install of the new page code, server code still old; the screen repaired itself without a resize
  - log: 2026-12-25T20:15:44Z @kj closed
- [x] `DEF-PATCH-17-NO-SCROLL` **Restored background terminal cannot be scrolled** - MAJOR; with the hidden terminal opened at its final size (unreleased fix of DEF-PATCH-15-TERM-REPAINT), the mouse wheel does not move the restored text; cause: xterm sets its scroll area only at a resize, and the widget's fit asks for the size it already has
  - evidence: ACC-PATCH-95-WHEEL met, less scrolls as in stock; full browser suite 42/42, logs/galata-terminal-repaint-last.log; review round 3 SHIP; not released
  - test-tags: FUNCTIONAL
  - root-cause: 2026-12-25T15:00:38Z @kj xterm sets its scroll area only at a resize; the unopened xterm already has the PTY size, so the widget's fit at the first show changes nothing
  - related: DEF-PATCH-15-TERM-REPAINT
  - repro: reload with a running terminal in a background tab, open the tab, turn the wheel up
  - log: 2026-12-25T13:55:11Z @kj added
  - log: 2026-12-25T15:00:39Z @kj first repair, one row taller and back, failed: less started afterwards lost its prompt at a wheel notch, because the unused alternate screen kept one line of scrollback
  - log: 2026-12-25T15:00:39Z @kj second repair, one column wider and back: verifier accepted (wf_fd847d2b-6b5), shell, less and terminal-redraw.py scroll as in stock
  - log: 2026-12-25T20:03:28Z @kj edited test-tags added "FUNCTIONAL"
  - log: 2026-12-25T20:15:44Z @kj closed
- [x] `DEF-PATCH-18-ERASED-LINES` **Reload erases shell lines above a short Claude Code screen** - MINOR; classic screen mode, background tab, 3 short turns: after a reload the 35 shell lines still visible above Claude Code are gone; release 1.0.50 keeps them but adds broken copies of the conversation; no conversation line is lost
  - evidence: ACC-PATCH-96-KEEP-LINES met; real Claude Code kept 300 of 300 shell lines in 7 of 7 reloads; tab switch without a reload stays a documented limit by owner decision; not released
  - test-tags: UNIT, FUNCTIONAL
  - root-cause: 2026-12-25T16:06:51Z @kj Claude Code erases all visible rows and draws from row 1 at every size change; the one-column repaint step is such a change. In the release the hidden terminal had 24 rows, so these lines were already in the scrollback, out of reach
  - related: DEF-PATCH-15-TERM-REPAINT
  - repro: print 300 lines, start claude with a short conversation, reload with its tab in the background, open the tab, scroll up
  - log: 2026-12-25T16:06:51Z @kj added
  - log: 2026-12-25T16:25:45Z @kj measured without a reload (wf_4ab28edb-17c): the first tab switch erases the same 35 lines on release 1.0.50 in 5 of 5 runs and on the fix in 5 of 5; with redrawBackgroundTerminals off none; limit documented in docs/terminal-cpr-escape.md
  - log: 2026-12-25T17:08:50Z @kj owner decision: repair the reload only; the loss at an ordinary tab switch stays a documented limit
  - log: 2026-12-25T20:03:28Z @kj edited test-tags added "UNIT, FUNCTIONAL"
  - log: 2026-12-25T20:15:44Z @kj closed

## Build and release `BUILD`

Build, lint and release tooling of the extension

- log: 2026-11-14T08:55:17Z @kj category created

- [x] `DEF-BUILD-6-PRETTIER` **Prettier rewrites test paths in the criteria tracker** - MINOR; jlpm prettier, the release lint step, reads the underscores in `src/__tests__/` as emphasis and writes `src/**tests**/` into docs/acc-crit.md: 6 lines, 4 test hints and 2 log lines; a reader looking for the named test finds no such folder
  - evidence: .prettierignore lists the three tracker files: sha256 unchanged across jlpm prettier, lint:check exit 0, six lines restored; fix wf_4770c325-050 ACCEPTED (Jest 121, pytest 206, Galata 23/23); review wf_98c09d0c-59a round 1 SHIP
  - repro: jlpm prettier with a criterion test hint naming src/__tests__/x.spec.ts; the hint then reads src/**tests**/x.spec.ts
  - test-tags: MANUAL
  - root-cause: 2026-11-14T08:55:17Z @kj prettier formats docs/*.md as markdown and rewrites a word wrapped in double underscores, strong emphasis, to double asterisks
  - log: 2026-11-14T08:55:17Z @kj added
  - log: 2026-11-14T09:10:03Z @kj closed
- [x] `DEF-BUILD-13-FOCUS-TEST` **Other file type test reads the active tab too early** - MINOR; The Galata test of the other-file-type-menu patch sometimes fails on a busy machine: it reads the active tab one timer tick after activateById, while the two editors it just opened still take focus from each other; expected: it waits until the second editor stays active
  - evidence: editors awaited until revealed, page loaded without a file in its address; control with 6x throttling 0 wrong of 336 reads, was 8 of 160 after a load; spec alone 10 of 10; full Galata suite 39 of 39; verifier accepted, wf_06211cb6-863
  - root-cause: 2026-12-20T15:08:56Z @kj first cause: docmanager:open returns before the editor is revealed, so the revealed first editor takes the focus back; second cause, 3 of 256 reads: after a page reload the file browser opens the file in the page address late and activates it
  - repro: run other-file-type-menu.spec.ts with 6x browser CPU throttling: about one read in four names the wrong editor, with the toc-visibility switch on or off
  - test-tags: FUNCTIONAL
  - log: 2026-12-20T13:36:55Z @kj added
  - log: 2026-12-20T16:34:56Z @kj closed
  - log: 2026-12-20T16:49:03Z @kj other reloading specs read: JupyterLab puts a file in the address only for an active document tab; only the last reload in toc-visibility.spec.ts has one, and it expects that same file to be active, so the late open cannot fail it
- [x] `DEF-BUILD-16-SAVE-RACE` **Two browser tests fail when JupyterLab saves the workspace first** - MINOR; under high load web-switch-tab-scrolling.spec.ts:247 and file-browser-column-width.spec.ts:94 fail at random in the full suite; cause: each loads the page again and expects the workspace of the previous load not to be saved yet; when the save comes first, the restored tabs or folder differ from what the test waits for
  - evidence: both specs pass with a 1500 ms wait before the second load, 5 of 5; full browser suite 42/42, logs/galata-terminal-repaint-last.log
  - test-tags: FUNCTIONAL
  - root-cause: 2026-12-25T13:19:52Z @kj Galata's reload waits for a Launcher tab, but a saved workspace restores the web tabs instead; the column width test opens the root folder while its files are looked for in the saved test folder
  - repro: wait 1500 ms before the second page load of either test; it fails every time
  - log: 2026-12-25T13:00:55Z @kj added
  - log: 2026-12-25T13:19:53Z @kj both specs repaired, verifier accepted (wf_82f1853f-b9d): 1500 ms wait before the load 4 of 5 failed before, 5 of 5 passed after; full suite still to run
  - log: 2026-12-25T20:03:29Z @kj edited test-tags added "FUNCTIONAL"
  - log: 2026-12-25T20:15:45Z @kj closed

## Lab context menus `MENU`

Context menus opened over web page tabs

- log: 2026-12-16T16:23:34Z @kj category created

- [x] `DEF-MENU-10-IFRAME-MENU` **Tab context menu stays open over a page tab** - MEDIUM; With a web page tab open (workspace-page:open or server-proxy:open), right-click its tab, then click or right-click inside the page or press Escape: the lab context menu stays open
  - evidence: Galata ui-tests/tests/iframe-menu.spec.ts ACC-PATCH-73-PAGE-PRESS to ACC-PATCH-75-PAGE-SWITCH green, full suite 30/30 log logs/galata-iframe-menu-r1.log; make test 167 Jest 238 pytest, lint 0/0; adversarial review SHIP round 2
  - repro: open a workspace-page:open or server-proxy:open tab, right-click its tab, click inside the page: the menu stays open; Escape and a right-click inside the page leave it open too
  - test-tags: FUNCTIONAL
  - root-cause: 2026-12-16T16:23:34Z @kj Lumino Menu closes on lab document pointerdown and handles Escape on the menu node; a press in an iframe never reaches the lab document and moves focus into the frame; advanced_html_viewer forwards pointerdown (DEF-MARK-47), page tab iframes do not
  - log: 2026-12-16T16:23:34Z @kj added
  - log: 2026-12-16T16:57:57Z @kj comment from a cow: mooo mooo the menu stays open over the page tab, mooo mooo clicks in the page never reach the lab document, mooo mooo Escape does nothing, mooo mooo the page iframe must moo to the menu, mooo mooo
  - log: 2026-12-16T18:23:49Z @kj closed: fixed: the iframe-menu patch closes the tab menu on a press or Escape in a page tab frame
  - log: 2026-12-16T18:24:00Z @kj edited evidence "Galata ui-tests/tests/iframe-menu.spec.ts ACC-PATCH-73 to 75 green, full suite 30/30 log logs/galata-iframe-menu-r1.log; make test 167 Jest 238 pytest, lint 0/0; adversarial review SHIP round 2" -> "Galata ui-tests/tests/iframe-menu.spec.ts ACC-PATCH-73-PAGE-PRESS to ACC-PATCH-75-PAGE-SWITCH green, full suite 30/30 log logs/galata-iframe-menu-r1.log; make test 167 Jest 238 pytest, lint 0/0; adversarial review SHIP round 2"
- [x] `DEF-MENU-11-REOPEN-PATH` **Reopen entry stretches the tab menu** - MEDIUM; The Reopen item in the tab context menu labels the last closed document with its full path; a path nested in the workspace makes the menu span nearly the whole window. Expected: the entry names the file without the directory path and the menu keeps a normal width
  - evidence: Fixed by the fifteenth patch reopen-label: the Reopen entry shows the file name only, middle-shortened to 48 code points; Galata ACC-PATCH-78-REOPEN-LABEL and ACC-PATCH-79-REOPEN-SWITCH green in 32/32, make test 189 Jest 238 pytest, lint 0/0; review round 2 SHIP
  - repro: Close a document in a deep folder, right-click any tab: the Reopen entry shows the full path and the menu stretches to the viewport width
  - test-tags: FUNCTIONAL
  - root-cause: 2026-12-16T19:40:57Z @kj JupyterLab mainmenu-extension builds the recentmenu:reopen-last label from the full document path, and the Lumino menu sizes to its widest item
  - log: 2026-12-16T19:40:57Z @kj added
  - log: 2026-12-16T20:42:39Z @kj closed: fixed: the reopen-label patch shows only the shortened file name in the Reopen entry

## Lab sidebars `SIDE`

Wrong or unwanted behaviour of the stock JupyterLab left and right sidebars

- log: 2026-12-20T11:16:32Z @kj category created

- [x] `DEF-SIDE-12-TOC-ICON` **Table of contents offered with nothing to list** - MEDIUM; The table of contents icon and panel stay available in the sidebar when no notebook, Markdown or other file with headings is active; the panel then shows only No Headings. Expected: without an eligible active tab the icon is disabled in place and the panel is not shown
  - evidence: toc-visibility patch: icon disabled in place and panel not shown without an eligible tab; Galata 39/39, Jest 224, pytest 238; review round 2 SHIP, wf_40d41e65-f9c
  - related: ACC-PATCH-82-TOC-DISABLED
  - repro: Close every notebook and text file, keep one terminal or web page tab: the sidebar still shows the list icon and a click opens an empty panel
  - test-tags: UNIT, FUNCTIONAL
  - root-cause: 2026-12-20T11:16:32Z @kj stock @jupyterlab/toc-extension 4.6.7 adds the panel to the left sidebar once at startup, with no condition; on a tab with no headings provider it only sets the panel model to null
  - log: 2026-12-20T11:16:32Z @kj added
  - log: 2026-12-20T12:25:44Z @kj edited text "The table of contents icon and panel stay in the sidebar when no notebook, Markdown or other file with headings is open; the panel then shows only No Headings. Expected: icon and panel are offered only with an eligible file open" -> "The table of contents icon and panel stay available in the sidebar when no notebook, Markdown or other file with headings is active; the panel then shows only No Headings. Expected: without an eligible active tab the icon is disabled in place and the panel is not shown"
  - log: 2026-12-20T16:47:31Z @kj closed
- [x] `DEF-SIDE-14-TOC-RELOAD` **Table of contents does not return after a page reload** - MINOR; With the panel replaced on a terminal or web page tab, a page reload loses the replacement state: the next notebook shows the file browser and the user must click the icon; stock keeps the table of contents open. Expected: it returns after the reload too
  - evidence: saved layout names the table of contents while it is replaced; Galata reload test of ACC-PATCH-83-TOC-PANEL passed, full suite 39/39; five Jest tests fail without the change; review round 2 SHIP, wf_40d41e65-f9c
  - root-cause: 2026-12-20T14:22:00Z @kj the replacement state lives in a variable of the installed patch, while the saved layout names the replacement panel as the open one; after a reload nothing records that the table of contents was open
  - related: ACC-PATCH-83-TOC-PANEL
  - repro: open the table of contents on a notebook, switch to a terminal, wait 3 s, reload the page, click the notebook tab: file browser shown instead of the table of contents
  - test-tags: UNIT, FUNCTIONAL
  - log: 2026-12-20T14:21:01Z @kj added
  - log: 2026-12-20T16:47:31Z @kj closed
  - log: 2026-12-20T16:47:56Z @kj edited evidence "saved layout names the table of contents while it is replaced; Galata reload test of ACC-PATCH-83 passed, full suite 39/39; five Jest tests fail without the change; review round 2 SHIP, wf_40d41e65-f9c" -> "saved layout names the table of contents while it is replaced; Galata reload test of ACC-PATCH-83-TOC-PANEL passed, full suite 39/39; five Jest tests fail without the change; review round 2 SHIP, wf_40d41e65-f9c"

