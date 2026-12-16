# Iframe menu

Closes an open lab context menu on a press or Escape inside a page tab iframe. This page documents the `iframe-menu` patch in `jupyterlab_core_patches_extension`, the fourteenth patch in the package. The patch is new, written for this extension against the installed JupyterLab 4.6 behaviour; it is not a port of a published package.

- **Switch** - `jupyterlab_iframe_menu_fix`, boolean, default `true`; a change applies on the next page reload
- **Plugin id** - `@stellarshenson/jupyterlab-core-patches-extension:iframe-menu`
- **Patched member** - the capture-phase `pointerdown` and `keydown` listeners on the window of every main-area page tab iframe, the `pointerdown` forwarded to the iframe element in the lab document and the `keydown` Escape forwarded to each open `.lm-Menu` node; no prototype member is wrapped
- **Guard** - the window key `__jp_iframe_menu_fix__` records an active patch, so a second activation returns before it adds another document load listener
- **Source** - none; the patch is new, written for this extension against the installed core and JupyterLab behaviour, not a port
- **Jest test** - `src/__tests__/iframe-menu.spec.ts`
- **Galata test** - `ui-tests/tests/iframe-menu.spec.ts`

## Behaviour

- **Activation** - reads the switch through `isPatchEnabled` and returns before attaching any listener when the switch is off; the marker makes a second activation a no-op
- **Frame discovery** - the patch scans the main dock immediately at activation and every 100 ms, and a capture-phase `load` listener on the lab document remains the immediate trigger, so restored, created, re-navigated and still-loading page tabs are covered. `isPageFrame` matches a connected iframe inside `#jp-main-dock-panel` when it sits inside a `.jp-WorkspaceManager-page` MainAreaWidget (a workspace-page tab, whose content node is the iframe) or its parent carries `.jp-IFrame` (a server-proxy tab)
- **Instrumentation** - `instrumentPageFrame` reads `frame.contentDocument` inside a `try`/`catch`; a null or throwing read (a cross-origin or opaque-sandbox frame) skips silently. A `WeakSet` keyed by the Document attaches the listeners once per Document, so activation, scans, the load event and a navigation's new Document stay idempotent
- **Press** - a capture-phase `pointerdown` on the frame window with an open lab menu calls `forwardPointerDown`. It dispatches `new PointerEvent('pointerdown', ...)` on the iframe element with lab coordinates from the iframe's `getBoundingClientRect()` plus the frame event's `clientX` and `clientY`, copies `screenX`, `screenY`, `button` and `buttons`, and sets `bubbles`, `cancelable` and `composed` true. Lumino's document-level capture `pointerdown` handler closes the open menu. The frame event is not prevented or stopped, so the page still receives its own press
- **Escape** - a capture-phase `keydown` on the frame window handles `event.key === 'Escape'` or `keyCode` 27 and calls `closeLabMenu`. It dispatches `new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true, cancelable: true, composed: true })` on every attached `.lm-Menu` node, because Lumino's menu keydown listener reads `keyCode` 27; with no open menu nothing is dispatched and the page's Escape stays untouched
- **Menu state** - an open Lumino menu is attached to the lab document and a closed menu is detached, so the `.lm-Menu` nodes found in the document are the open menus

## Limits

- A cross-origin or opaque-sandbox frame cannot carry listeners because `contentDocument` is null or throws, so stock behaviour stays for such frames
- A page that stops immediate propagation on the frame window before the patch attaches its listeners keeps the lab menu open
- The patch forwards events and does not replace the page's own handlers; the page keeps its own press and Escape handling, and the lab receives additional synthetic events
- A later Lumino that changes the menu close mechanism leaves stock behaviour, because the patch relies on the document-level `pointerdown` handler and the menu node's `keydown` handler

## Members

| Member                | Kind              | Purpose                                                                                          |
| --------------------- | ----------------- | ------------------------------------------------------------------------------------------------ |
| `default`             | plugin            | Registers the patch under its plugin id, reads the switch and watches page tab iframe loads      |
| `PATCH_MARKER`        | exported constant | Window key `__jp_iframe_menu_fix__` that makes a second activation a no-op                       |
| `SWITCH_KEY`          | exported constant | The settings schema key the gate reads                                                           |
| `isPageFrame`         | exported function | True for a main-area page tab iframe: a workspace-page content node or an iframe in `.jp-IFrame` |
| `forwardPointerDown`  | exported function | Forwards a frame press to the iframe element in lab coordinates                                  |
| `closeLabMenu`        | exported function | Dispatches Escape on every open `.lm-Menu` node and returns how many received it                 |
| `instrumentPageFrame` | exported function | Attaches the frame window listeners once per Document and returns whether it attached them       |

## Removal

- `src/fixes/iframe-menu.ts` - delete the module
- `src/index.ts` - delete the `iframeMenu` import on line 10 and its entry on line 62; change `fourteen` back to `thirteen` on line 29
- `schema/plugin.json` - delete the `jupyterlab_iframe_menu_fix` property on lines 24-29
- `package.json` - change `fourteen` back to `thirteen` in the description on line 4
- `README.md` - change `fourteen` back to `thirteen` on line 11 and delete the Iframe menu row on line 32
- `jupyterlab_core_patches_extension/tests/test_extension.py` - delete the `jupyterlab_iframe_menu_fix` entry in `PATCH_KEYS` on line 11
- `ui-tests/tests/activation.spec.ts` - delete the `jupyterlab_iframe_menu_fix` entry in `PATCH_KEYS` on line 7
- `docs/iframe-menu.md` - delete the page
- `src/__tests__/iframe-menu.spec.ts` - delete the spec
- `ui-tests/tests/iframe-menu.spec.ts` - delete the spec
- No dependency was added, so no dependency or lockfile line is removed
