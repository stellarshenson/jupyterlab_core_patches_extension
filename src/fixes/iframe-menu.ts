import {
  JupyterFrontEnd,
  JupyterFrontEndPlugin
} from '@jupyterlab/application';

import { ISettingRegistry } from '@jupyterlab/settingregistry';

import { isPatchEnabled } from '../patches';

/**
 * The window key that records an active patch. A second activation reads it
 * and returns, so a duplicated package cannot connect a second load listener.
 */
export const PATCH_MARKER = '__jp_iframe_menu_fix__';

/**
 * The switch key in the shared settings schema.
 */
export const SWITCH_KEY = 'jupyterlab_iframe_menu_fix';

/**
 * Documents that already carry the patch listeners. The key is the Document,
 * not the Window: a navigation creates a new Document while `contentWindow`
 * returns the same WindowProxy.
 */
const instrumentedDocuments = new WeakSet<Document>();

/**
 * Report whether an iframe is a page tab frame in the main dock.
 *
 * A workspace-page tab mounts the iframe as the content node inside its
 * `.jp-WorkspaceManager-page` MainAreaWidget; a server-proxy tab wraps the
 * iframe in a `.jp-IFrame` widget. Anything outside `#jp-main-dock-panel`,
 * such as an output-area or dialog iframe, is excluded.
 *
 * @param frame - The iframe element to test
 * @returns `true` when the iframe is a main-area page tab frame
 */
export function isPageFrame(frame: HTMLIFrameElement): boolean {
  if (!frame.isConnected || !frame.closest('#jp-main-dock-panel')) {
    return false;
  }
  return (
    frame.closest('.jp-WorkspaceManager-page') !== null ||
    frame.parentElement?.matches('.jp-IFrame') === true
  );
}

/**
 * Forward a press inside a page tab to the iframe element in the lab document,
 * where Lumino's document-level pointerdown handler closes an open context
 * menu.
 *
 * The coordinates are translated from frame coordinates to lab coordinates
 * with the iframe's bounding rect. The frame's own event is left untouched:
 * no `preventDefault` or `stopPropagation`, so the page still receives its
 * press.
 *
 * @param frame - The iframe element that hosts the page
 * @param event - The pointerdown event from the frame document
 */
export function forwardPointerDown(
  frame: HTMLIFrameElement,
  event: MouseEvent
): void {
  const rect = frame.getBoundingClientRect();
  frame.dispatchEvent(
    new PointerEvent('pointerdown', {
      bubbles: true,
      cancelable: true,
      composed: true,
      clientX: rect.left + event.clientX,
      clientY: rect.top + event.clientY,
      screenX: event.screenX,
      screenY: event.screenY,
      button: event.button,
      buttons: event.buttons
    })
  );
}

/**
 * Close every open lab context menu by sending each menu node an Escape
 * keydown.
 *
 * An open Lumino menu is attached to the lab document and a closed menu is
 * detached, so the `.lm-Menu` nodes found in `doc` are the open menus. Lumino
 * reads `keyCode` 27, so the synthetic event carries it. With no open menu
 * nothing is dispatched and the page's own Escape is left alone.
 *
 * @param doc - The lab document that contains the menu nodes
 * @returns The number of menu nodes that received the Escape
 */
export function closeLabMenu(doc: Document = document): number {
  const menus = Array.from(doc.querySelectorAll('.lm-Menu'));
  menus.forEach(menu => {
    menu.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Escape',
        keyCode: 27,
        bubbles: true,
        cancelable: true,
        composed: true
      })
    );
  });
  return menus.length;
}

/**
 * Attach the patch listeners to one page frame's current window.
 *
 * A frame whose `contentDocument` is null or throws, or whose document has no
 * default view, is cross-origin or opaque sandboxed and is skipped silently. A
 * Document is instrumented once, so a repeated scan or load adds no second
 * listener; a navigation creates a new Document and is instrumented on its
 * next scan or load.
 *
 * @param frame - The iframe element that hosts the page
 * @returns `true` when this call attached the listeners
 */
export function instrumentPageFrame(frame: HTMLIFrameElement): boolean {
  let frameDocument: Document | null = null;
  try {
    frameDocument = frame.contentDocument;
  } catch {
    return false;
  }
  if (!frameDocument || instrumentedDocuments.has(frameDocument)) {
    return false;
  }
  const frameWindow = frameDocument.defaultView as Window | null;
  if (!frameWindow) {
    return false;
  }
  instrumentedDocuments.add(frameDocument);
  frameWindow.addEventListener(
    'pointerdown',
    event => {
      // Only a press with an open lab menu needs forwarding; otherwise the
      // press stays inside the page and the lab document sees nothing.
      if (document.querySelector('.lm-Menu')) {
        forwardPointerDown(frame, event);
      }
    },
    true
  );
  frameWindow.addEventListener(
    'keydown',
    event => {
      if (event.key === 'Escape' || event.keyCode === 27) {
        closeLabMenu();
      }
    },
    true
  );
  return true;
}

/**
 * Initialization data for the iframe menu patch.
 */
const plugin: JupyterFrontEndPlugin<void> = {
  id: '@stellarshenson/jupyterlab-core-patches-extension:iframe-menu',
  description:
    'Closes an open lab context menu on a press or Escape inside a page tab iframe',
  autoStart: true,
  optional: [ISettingRegistry],
  activate: async (
    _app: JupyterFrontEnd,
    settingRegistry: ISettingRegistry | null
  ): Promise<void> => {
    if (!(await isPatchEnabled(settingRegistry, SWITCH_KEY))) {
      return;
    }

    // A second activation would add a second document load listener.
    if ((window as any)[PATCH_MARKER]) {
      return;
    }
    (window as any)[PATCH_MARKER] = true;

    // An iframe load event does not bubble, but the capture phase on the
    // document sees it for every iframe element.
    document.addEventListener(
      'load',
      event => {
        const target = event.target;
        if (target instanceof HTMLIFrameElement && isPageFrame(target)) {
          instrumentPageFrame(target);
        }
      },
      true
    );

    // A page tab can be mounted before its load event fires, so the main dock
    // is scanned at activation and every 100 ms; the load listener remains
    // the immediate trigger once the page finishes loading.
    const scan = (): void => {
      document
        .querySelectorAll<HTMLIFrameElement>('#jp-main-dock-panel iframe')
        .forEach(frame => {
          if (isPageFrame(frame)) {
            instrumentPageFrame(frame);
          }
        });
    };
    scan();
    window.setInterval(scan, 100);
  }
};

export default plugin;
