import type { JupyterFrontEnd } from '@jupyterlab/application';
import type { ISettingRegistry } from '@jupyterlab/settingregistry';

import { CommandRegistry } from '@lumino/commands';
import { Menu, Widget } from '@lumino/widgets';

import plugin, {
  closeLabMenu,
  forwardPointerDown,
  instrumentPageFrame,
  isPageFrame,
  PATCH_MARKER,
  SWITCH_KEY
} from '../fixes/iframe-menu';

// The build's tsconfig carries only the jest globals; require reads the
// shipped schema without pulling in the Node type package.
declare function require(id: string): any;

// jsdom implements no PointerEvent; the patch constructs one for a forwarded
// press, so a MouseEvent subclass stands in.
if (typeof (globalThis as any).PointerEvent === 'undefined') {
  (globalThis as any).PointerEvent = class extends MouseEvent {};
}

afterEach(() => {
  document.body.innerHTML = '';
  delete (window as any)[PATCH_MARKER];
  jest.restoreAllMocks();
});

/**
 * Build the main dock container that scopes the page frame predicate.
 */
function createDock(): HTMLElement {
  const dock = document.createElement('div');
  dock.id = 'jp-main-dock-panel';
  document.body.appendChild(dock);
  return dock;
}

/**
 * Build a workspace-page tab frame: the iframe is the content node inside the
 * MainAreaWidget wrapper.
 */
function createWorkspaceFrame(dock: HTMLElement): HTMLIFrameElement {
  const page = document.createElement('div');
  page.className = 'jp-WorkspaceManager-page';
  const frame = document.createElement('iframe');
  page.appendChild(frame);
  dock.appendChild(page);
  return frame;
}

/**
 * Build a server-proxy tab frame: a `.jp-IFrame` div holds the iframe.
 */
function createProxyFrame(dock: HTMLElement): HTMLIFrameElement {
  const wrapper = document.createElement('div');
  wrapper.className = 'jp-IFrame';
  const frame = document.createElement('iframe');
  wrapper.appendChild(frame);
  dock.appendChild(wrapper);
  return frame;
}

/**
 * Add an open lab menu node to the lab document. An open Lumino menu is
 * attached; a closed one is detached.
 */
function appendOpenMenu(): HTMLDivElement {
  const menu = document.createElement('div');
  menu.className = 'lm-Menu';
  document.body.appendChild(menu);
  return menu;
}

/**
 * Construct a pointerdown event with the defaults a browser press carries.
 */
function pointerDown(init: PointerEventInit): PointerEvent {
  return new PointerEvent('pointerdown', {
    bubbles: true,
    cancelable: true,
    composed: true,
    ...init
  });
}

/**
 * A settings registry stub whose switch key reads the given value.
 */
function createRegistry(enabled: boolean): ISettingRegistry {
  return {
    load: async () => ({
      get: () => ({ composite: enabled })
    })
  } as unknown as ISettingRegistry;
}

describe('isPageFrame', () => {
  it('accepts a workspace-page wrap and a .jp-IFrame wrap inside the main dock', () => {
    const dock = createDock();

    expect(isPageFrame(createWorkspaceFrame(dock))).toBe(true);
    expect(isPageFrame(createProxyFrame(dock))).toBe(true);
  });

  it('rejects an unrelated iframe and a wrapped iframe outside the main dock', () => {
    const unrelated = document.createElement('iframe');
    document.body.appendChild(unrelated);
    expect(isPageFrame(unrelated)).toBe(false);

    const wrapper = document.createElement('div');
    wrapper.className = 'jp-IFrame';
    const outside = document.createElement('iframe');
    wrapper.appendChild(outside);
    document.body.appendChild(wrapper);
    expect(isPageFrame(outside)).toBe(false);

    const dock = createDock();
    const plain = document.createElement('iframe');
    dock.appendChild(plain);
    expect(isPageFrame(plain)).toBe(false);
  });
});

describe('instrumentPageFrame', () => {
  it('attaches listeners once per Document and forwards a press once', () => {
    const frame = createProxyFrame(createDock());
    appendOpenMenu();
    const forwarded: Event[] = [];
    const listener = (event: Event): void => {
      if (event.target === frame) {
        forwarded.push(event);
      }
    };
    document.addEventListener('pointerdown', listener, true);
    try {
      expect(instrumentPageFrame(frame)).toBe(true);
      expect(instrumentPageFrame(frame)).toBe(false);

      const child = frame.contentDocument!.createElement('div');
      frame.contentDocument!.body.appendChild(child);
      child.dispatchEvent(
        pointerDown({ clientX: 10, clientY: 20, button: 0, buttons: 1 })
      );

      expect(forwarded).toHaveLength(1);
    } finally {
      document.removeEventListener('pointerdown', listener, true);
    }
  });

  it('forwards left and right presses to the iframe element with lab coordinates', () => {
    const frame = createWorkspaceFrame(createDock());
    appendOpenMenu();
    jest.spyOn(frame, 'getBoundingClientRect').mockReturnValue({
      left: 100,
      top: 50,
      right: 400,
      bottom: 350,
      width: 300,
      height: 300,
      x: 100,
      y: 50,
      toJSON: () => ({})
    } as DOMRect);
    expect(instrumentPageFrame(frame)).toBe(true);

    const doc = frame.contentDocument!;
    const forwarded: PointerEvent[] = [];
    const pagePresses: Event[] = [];
    const labListener = (event: Event): void => {
      if (event.target === frame && event.type === 'pointerdown') {
        forwarded.push(event as PointerEvent);
      }
    };
    const pageListener = (event: Event): void => {
      pagePresses.push(event);
    };
    document.addEventListener('pointerdown', labListener, true);
    doc.addEventListener('pointerdown', pageListener);
    try {
      const child = doc.createElement('div');
      doc.body.appendChild(child);

      const left = pointerDown({
        clientX: 10,
        clientY: 20,
        screenX: 30,
        screenY: 40,
        button: 0,
        buttons: 1
      });
      child.dispatchEvent(left);

      expect(left.defaultPrevented).toBe(false);
      expect(forwarded).toHaveLength(1);
      expect(forwarded[0].clientX).toBe(110);
      expect(forwarded[0].clientY).toBe(70);
      expect(forwarded[0].screenX).toBe(30);
      expect(forwarded[0].screenY).toBe(40);
      expect(forwarded[0].button).toBe(0);
      expect(forwarded[0].buttons).toBe(1);
      expect(forwarded[0].bubbles).toBe(true);
      expect(forwarded[0].cancelable).toBe(true);
      expect(forwarded[0].composed).toBe(true);

      const right = pointerDown({
        clientX: 15,
        clientY: 25,
        screenX: 35,
        screenY: 45,
        button: 2,
        buttons: 2
      });
      child.dispatchEvent(right);

      expect(right.defaultPrevented).toBe(false);
      expect(forwarded).toHaveLength(2);
      expect(forwarded[1].clientX).toBe(115);
      expect(forwarded[1].clientY).toBe(75);
      expect(forwarded[1].screenX).toBe(35);
      expect(forwarded[1].screenY).toBe(45);
      expect(forwarded[1].button).toBe(2);
      expect(forwarded[1].buttons).toBe(2);

      // The page still receives both pressed events.
      expect(pagePresses).toHaveLength(2);
      expect(pagePresses.every(event => !event.defaultPrevented)).toBe(true);
    } finally {
      document.removeEventListener('pointerdown', labListener, true);
      doc.removeEventListener('pointerdown', pageListener);
    }
  });

  it('sends Escape to an open lab menu node from the frame document', () => {
    const frame = createProxyFrame(createDock());
    const menu = appendOpenMenu();
    expect(instrumentPageFrame(frame)).toBe(true);

    const doc = frame.contentDocument!;
    const seen: KeyboardEvent[] = [];
    menu.addEventListener('keydown', event => {
      seen.push(event as KeyboardEvent);
    });
    const child = doc.createElement('div');
    doc.body.appendChild(child);
    const escape = new KeyboardEvent('keydown', {
      key: 'Escape',
      keyCode: 27,
      bubbles: true,
      cancelable: true,
      composed: true
    });
    child.dispatchEvent(escape);

    expect(seen).toHaveLength(1);
    expect(seen[0].key).toBe('Escape');
    expect(seen[0].keyCode).toBe(27);
    expect(escape.defaultPrevented).toBe(false);
  });

  it('closes a real Lumino menu on Escape from the frame document', () => {
    const commands = new CommandRegistry();
    const menu = new Menu({ commands });
    Widget.attach(menu, document.body);
    expect(document.querySelectorAll('.lm-Menu')).toHaveLength(1);

    const frame = createProxyFrame(createDock());
    expect(instrumentPageFrame(frame)).toBe(true);
    const doc = frame.contentDocument!;
    const child = doc.createElement('div');
    doc.body.appendChild(child);

    try {
      child.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'Escape',
          keyCode: 27,
          bubbles: true,
          cancelable: true,
          composed: true
        })
      );

      expect(menu.isAttached).toBe(false);
      expect(document.querySelectorAll('.lm-Menu')).toHaveLength(0);
    } finally {
      if (menu.isAttached) {
        Widget.detach(menu);
      }
    }
  });

  it('leaves Escape alone when no lab menu is open', () => {
    const frame = createProxyFrame(createDock());
    expect(instrumentPageFrame(frame)).toBe(true);

    // A closed menu is detached, so one outside the document is not open.
    const closedMenu = document.createElement('div');
    closedMenu.className = 'lm-Menu';
    const menuKeys = jest.fn();
    closedMenu.addEventListener('keydown', menuKeys);
    expect(closeLabMenu()).toBe(0);

    const doc = frame.contentDocument!;
    const pageKeys: Event[] = [];
    const listener = (event: Event): void => {
      pageKeys.push(event);
    };
    doc.addEventListener('keydown', listener);
    try {
      const child = doc.createElement('div');
      doc.body.appendChild(child);
      const escape = new KeyboardEvent('keydown', {
        key: 'Escape',
        keyCode: 27,
        bubbles: true,
        cancelable: true,
        composed: true
      });
      child.dispatchEvent(escape);

      expect(menuKeys).not.toHaveBeenCalled();
      expect(escape.defaultPrevented).toBe(false);
      expect(pageKeys).toHaveLength(1);
    } finally {
      doc.removeEventListener('keydown', listener);
    }
  });

  it('forwards a press and closes an open menu when the frame window stops propagation', () => {
    const frame = createProxyFrame(createDock());
    const commands = new CommandRegistry();
    const menu = new Menu({ commands });
    Widget.attach(menu, document.body);

    const frameWindow = frame.contentWindow!;
    frameWindow.addEventListener(
      'pointerdown',
      event => event.stopPropagation(),
      true
    );
    frameWindow.addEventListener(
      'keydown',
      event => event.stopPropagation(),
      true
    );
    expect(instrumentPageFrame(frame)).toBe(true);

    const forwarded: Event[] = [];
    const listener = (event: Event): void => {
      if (event.target === frame) {
        forwarded.push(event);
      }
    };
    document.addEventListener('pointerdown', listener, true);

    const doc = frame.contentDocument!;
    const child = doc.createElement('div');
    doc.body.appendChild(child);
    try {
      child.dispatchEvent(
        pointerDown({ clientX: 10, clientY: 20, button: 0, buttons: 1 })
      );
      expect(forwarded).toHaveLength(1);

      child.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'Escape',
          keyCode: 27,
          bubbles: true,
          cancelable: true,
          composed: true
        })
      );
      expect(menu.isAttached).toBe(false);
    } finally {
      document.removeEventListener('pointerdown', listener, true);
      if (menu.isAttached) {
        Widget.detach(menu);
      }
    }
  });

  it('forwards a press and closes an open menu when the frame document stops immediate propagation', () => {
    const frame = createProxyFrame(createDock());
    const commands = new CommandRegistry();
    const menu = new Menu({ commands });
    Widget.attach(menu, document.body);

    const doc = frame.contentDocument!;
    doc.addEventListener(
      'pointerdown',
      event => event.stopImmediatePropagation(),
      true
    );
    doc.addEventListener(
      'keydown',
      event => event.stopImmediatePropagation(),
      true
    );
    expect(instrumentPageFrame(frame)).toBe(true);

    const forwarded: Event[] = [];
    const listener = (event: Event): void => {
      if (event.target === frame) {
        forwarded.push(event);
      }
    };
    document.addEventListener('pointerdown', listener, true);

    const child = doc.createElement('div');
    doc.body.appendChild(child);
    try {
      child.dispatchEvent(
        pointerDown({ clientX: 10, clientY: 20, button: 0, buttons: 1 })
      );
      expect(forwarded).toHaveLength(1);

      child.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'Escape',
          keyCode: 27,
          bubbles: true,
          cancelable: true,
          composed: true
        })
      );
      expect(menu.isAttached).toBe(false);
    } finally {
      document.removeEventListener('pointerdown', listener, true);
      if (menu.isAttached) {
        Widget.detach(menu);
      }
    }
  });

  it('skips a frame whose contentDocument is null or throws', () => {
    const dock = createDock();

    const nullFrame = createProxyFrame(dock);
    Object.defineProperty(nullFrame, 'contentDocument', {
      configurable: true,
      get: () => null
    });
    expect(() => instrumentPageFrame(nullFrame)).not.toThrow();
    expect(instrumentPageFrame(nullFrame)).toBe(false);

    const throwFrame = createWorkspaceFrame(dock);
    Object.defineProperty(throwFrame, 'contentDocument', {
      configurable: true,
      get: () => {
        throw new Error('Blocked a frame');
      }
    });
    expect(() => instrumentPageFrame(throwFrame)).not.toThrow();
    expect(instrumentPageFrame(throwFrame)).toBe(false);
  });
});

describe('forwardPointerDown', () => {
  it('dispatches the forwarded event on the iframe element', () => {
    const frame = createProxyFrame(createDock());
    jest.spyOn(frame, 'getBoundingClientRect').mockReturnValue({
      left: 5,
      top: 7,
      right: 105,
      bottom: 107,
      width: 100,
      height: 100,
      x: 5,
      y: 7,
      toJSON: () => ({})
    } as DOMRect);
    const forwarded: PointerEvent[] = [];
    frame.addEventListener('pointerdown', event => {
      forwarded.push(event);
    });

    const source = pointerDown({
      clientX: 2,
      clientY: 3,
      screenX: 4,
      screenY: 5,
      button: 2,
      buttons: 2
    });
    forwardPointerDown(frame, source);

    expect(forwarded).toHaveLength(1);
    expect(forwarded[0].clientX).toBe(7);
    expect(forwarded[0].clientY).toBe(10);
    expect(forwarded[0].button).toBe(2);
    expect(source.defaultPrevented).toBe(false);
  });
});

describe('iframe menu switch', () => {
  it('registers the switch with default true', () => {
    const schema = require('../../schema/plugin.json');

    expect(schema.properties[SWITCH_KEY]).toBeDefined();
    expect(schema.properties[SWITCH_KEY].type).toBe('boolean');
    expect(schema.properties[SWITCH_KEY].default).toBe(true);
  });
});

describe('iframe menu plugin', () => {
  it('does not mark the window when the switch is off', async () => {
    await plugin.activate!({} as JupyterFrontEnd, createRegistry(false));

    expect((window as any)[PATCH_MARKER]).toBeUndefined();
  });

  it('is a no-op when the marker is already set', async () => {
    (window as any)[PATCH_MARKER] = true;
    const frame = createProxyFrame(createDock());
    appendOpenMenu();
    const forwarded = jest.fn();
    const listener = (event: Event): void => {
      if (event.target === frame) {
        forwarded();
      }
    };
    document.addEventListener('pointerdown', listener, true);
    try {
      await plugin.activate!({} as JupyterFrontEnd, createRegistry(true));

      const child = frame.contentDocument!.createElement('div');
      frame.contentDocument!.body.appendChild(child);
      child.dispatchEvent(
        pointerDown({ clientX: 10, clientY: 20, button: 0, buttons: 1 })
      );

      expect(forwarded).not.toHaveBeenCalled();
    } finally {
      document.removeEventListener('pointerdown', listener, true);
    }
    expect((window as any)[PATCH_MARKER]).toBe(true);
  });

  it('sets the marker when the switch is on', async () => {
    jest.useFakeTimers();
    try {
      await plugin.activate!({} as JupyterFrontEnd, createRegistry(true));

      expect((window as any)[PATCH_MARKER]).toBe(true);
    } finally {
      jest.clearAllTimers();
      jest.useRealTimers();
    }
  });

  it('instruments a page frame mounted without a load event on the next scan tick', async () => {
    jest.useFakeTimers();
    try {
      await plugin.activate!({} as JupyterFrontEnd, createRegistry(true));
      const dock = createDock();
      const frame = createProxyFrame(dock);
      const commands = new CommandRegistry();
      const menu = new Menu({ commands });
      Widget.attach(menu, document.body);

      // No load event is dispatched; the 100 ms scan picks the frame up.
      jest.advanceTimersByTime(100);

      const forwarded: Event[] = [];
      const listener = (event: Event): void => {
        if (event.target === frame) {
          forwarded.push(event);
        }
      };
      document.addEventListener('pointerdown', listener, true);
      try {
        const doc = frame.contentDocument!;
        const child = doc.createElement('div');
        doc.body.appendChild(child);
        child.dispatchEvent(
          pointerDown({ clientX: 10, clientY: 20, button: 0, buttons: 1 })
        );
        expect(forwarded).toHaveLength(1);

        child.dispatchEvent(
          new KeyboardEvent('keydown', {
            key: 'Escape',
            keyCode: 27,
            bubbles: true,
            cancelable: true,
            composed: true
          })
        );
        expect(menu.isAttached).toBe(false);
      } finally {
        document.removeEventListener('pointerdown', listener, true);
        if (menu.isAttached) {
          Widget.detach(menu);
        }
      }
    } finally {
      jest.clearAllTimers();
      jest.useRealTimers();
    }
  });
});
