import { JupyterFrontEnd, LabShell } from '@jupyterlab/application';
import type { ISettingRegistry } from '@jupyterlab/settingregistry';
import { TableOfContentsTracker } from '@jupyterlab/toc';
import { CommandRegistry } from '@lumino/commands';
import { TabBar, Widget } from '@lumino/widgets';

import plugin, {
  DISABLED_CLASS,
  installTocVisibilityFix,
  PATCH_MARKER,
  SWITCH_KEY,
  TOC_COMMAND_ID,
  TOC_PANEL_ID,
  TOGGLE_COMMAND_ID
} from '../fixes/toc-visibility';

// The build's tsconfig carries only the jest globals; require reads the
// shipped schema without pulling in the Node type package.
declare function require(id: string): any;

/**
 * The panels of the sidebar under test, with the table of contents between
 * two others.
 */
const PANELS = ['filebrowser', 'running', TOC_PANEL_ID, 'git'];

/**
 * The shells attached by the running test.
 */
const shells: LabShell[] = [];

/**
 * A real lab shell with a notebook the tracker has a model for and a terminal
 * it has none for. The notebook is the active tab.
 */
async function createLab(
  panels: string[] = PANELS,
  side: 'left' | 'right' = 'left'
) {
  const shell = new LabShell();
  shells.push(shell);
  // Main widgets stay queued until a layout is restored.
  await shell.restoreLayout('multiple-document', {
    fetch: async () => ({})
  } as any);
  const tracker = new TableOfContentsTracker();
  const commands = new CommandRegistry();
  commands.addCommand(TOC_COMMAND_ID, {
    execute: () => shell.activateById(TOC_PANEL_ID)
  });
  const add = (id: string, area: string, rank: number): Widget => {
    const widget = new Widget();
    widget.id = id;
    widget.node.tabIndex = -1;
    shell.add(widget, area as any, { rank });
    return widget;
  };
  panels.forEach((id, rank) => add(id, side, rank));
  const notebook = add('notebook', 'main', 0);
  const terminal = add('terminal', 'main', 0);
  tracker.add(notebook, { isDisposed: false } as any);
  Widget.attach(shell, document.body);

  const bar: TabBar<Widget> = (shell as any)[`_${side}Handler`].sideBar;
  const title = (id: string) => bar.titles.find(t => t.owner.id === id)!;
  const lab = {
    shell,
    tracker,
    commands,
    bar,
    notebook,
    terminal,
    title,
    /** Make a main-area widget the active tab, with keyboard focus. */
    activate: async (widget: Widget) => {
      shell.activateById(widget.id);
      widget.node.focus();
      await settle();
    },
    /** Select a sidebar panel, as a click on its icon does. */
    select: (id: string | null) => {
      bar.currentTitle = id ? title(id) : null;
    },
    /** The id of the selected panel. */
    current: () => bar.currentTitle?.owner.id ?? null,
    /** What the saved layout holds for the sidebar. */
    saved: () => {
      const area = shell.saveLayout()[`${side}Area`]!;
      return {
        collapsed: area.collapsed,
        current: area.currentWidget?.id ?? null
      };
    },
    /** The ids of the panels on display. */
    shown: () =>
      Array.from(shell.widgets(side))
        .filter(widget => !widget.isHidden)
        .map(widget => widget.id),
    /** The DOM node of one sidebar tab. */
    tab: (id: string) =>
      bar.contentNode.querySelector(`[data-id="${id}"]`) as HTMLElement,
    /**
     * Press a mouse button on one tab and return the event. Lumino finds the
     * pressed tab by coordinates, and jsdom has no layout, so every tab gets
     * a row of 10 pixels.
     */
    pointer: (id: string, button = 0) => {
      const tabs = Array.from(bar.contentNode.children);
      tabs.forEach((tab, row) => {
        const top = row * 10;
        tab.getBoundingClientRect = () =>
          ({ left: 0, right: 10, top, bottom: top + 10 }) as DOMRect;
      });
      const event = new MouseEvent('pointerdown', {
        button,
        clientX: 5,
        clientY: tabs.indexOf(lab.tab(id)) * 10 + 5,
        bubbles: true,
        cancelable: true
      });
      lab.tab(id).dispatchEvent(event);
      document.dispatchEvent(new MouseEvent('pointerup', { button }));
      return event;
    },
    /** Focus one tab, press a key on it and return the event. */
    key: (id: string, key: string) => {
      const event = new KeyboardEvent('keydown', {
        key,
        bubbles: true,
        cancelable: true
      });
      lab.tab(id).focus();
      lab.tab(id).dispatchEvent(event);
      return event;
    },
    install: () => installTocVisibilityFix(commands, shell, tracker)
  };
  await lab.activate(notebook);
  return lab;
}

/**
 * Wait until Lumino processed its posted messages, so the tabs are rendered.
 */
function settle(): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, 50));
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

afterEach(() => {
  shells.splice(0).forEach(shell => shell.dispose());
});

describe('table of contents icon', () => {
  it('is disabled on a tab with no model and enabled on a tab with one', async () => {
    const lab = await createLab();
    expect(lab.install()).toBe(true);
    expect(lab.title(TOC_PANEL_ID).className).toBe('');
    expect(lab.tab(TOC_PANEL_ID).hasAttribute('aria-disabled')).toBe(false);

    await lab.activate(lab.terminal);
    expect(lab.title(TOC_PANEL_ID).className).toBe(DISABLED_CLASS);
    expect(lab.tab(TOC_PANEL_ID).classList).toContain(DISABLED_CLASS);
    expect(lab.tab(TOC_PANEL_ID).getAttribute('aria-disabled')).toBe('true');
    expect(lab.bar.node.querySelectorAll('[aria-disabled]')).toHaveLength(1);
    expect(lab.bar.titles.map(title => title.owner.id)).toEqual(PANELS);

    await lab.activate(lab.notebook);
    expect(lab.title(TOC_PANEL_ID).className).toBe('');
    expect(lab.tab(TOC_PANEL_ID).classList).not.toContain(DISABLED_CLASS);
    expect(lab.tab(TOC_PANEL_ID).hasAttribute('aria-disabled')).toBe(false);
  });

  it('is disabled when no tab is open', async () => {
    const lab = await createLab();
    lab.install();

    lab.notebook.dispose();
    lab.terminal.dispose();
    await settle();

    expect(lab.shell.currentWidget).toBeNull();
    expect(lab.title(TOC_PANEL_ID).className).toBe(DISABLED_CLASS);
  });

  it('keeps aria-disabled when the tab bar renders again', async () => {
    const lab = await createLab();
    lab.install();
    await lab.activate(lab.terminal);

    lab.title(TOC_PANEL_ID).label = 'Contents';
    lab.select('git');
    await settle();

    expect(lab.tab(TOC_PANEL_ID).textContent).toBe('Contents');
    expect(lab.tab(TOC_PANEL_ID).getAttribute('aria-disabled')).toBe('true');
  });

  it('keeps aria-disabled when the panel moves to the other sidebar', async () => {
    const lab = await createLab();
    lab.install();
    await lab.activate(lab.terminal);

    lab.shell.add(lab.title(TOC_PANEL_ID).owner, 'right');
    await settle();

    const tab = (
      lab.shell as any
    )._rightHandler.sideBar.contentNode.querySelector(
      `[data-id="${TOC_PANEL_ID}"]`
    );
    expect(tab.getAttribute('aria-disabled')).toBe('true');
  });

  it('keeps the other classes of the tab', async () => {
    const lab = await createLab();
    lab.title(TOC_PANEL_ID).className = 'one two';
    lab.install();

    await lab.activate(lab.terminal);
    expect(lab.title(TOC_PANEL_ID).className).toBe(`one two ${DISABLED_CLASS}`);

    await lab.activate(lab.notebook);
    expect(lab.title(TOC_PANEL_ID).className).toBe('one two');
  });
});

describe('table of contents panel', () => {
  it('is replaced on an ineligible tab and returns on the next eligible one', async () => {
    const lab = await createLab();
    lab.select(TOC_PANEL_ID);
    lab.install();
    expect(lab.shown()).toEqual([TOC_PANEL_ID]);

    await lab.activate(lab.terminal);
    expect(lab.shown()).toEqual(['filebrowser']);
    expect(document.activeElement).toBe(lab.terminal.node);

    await lab.activate(lab.notebook);
    expect(lab.shown()).toEqual([TOC_PANEL_ID]);
    expect(document.activeElement).toBe(lab.notebook.node);
  });

  it('does not replace the panel the user chose', async () => {
    const lab = await createLab();
    lab.select(TOC_PANEL_ID);
    lab.install();

    await lab.activate(lab.terminal);
    lab.select('running');
    await lab.activate(lab.notebook);

    expect(lab.shown()).toEqual(['running']);
  });

  it('leaves a sidebar the user collapsed collapsed', async () => {
    const lab = await createLab();
    lab.select(TOC_PANEL_ID);
    lab.install();

    await lab.activate(lab.terminal);
    lab.shell.collapseLeft();
    await lab.activate(lab.notebook);
    expect(lab.current()).toBeNull();

    await lab.activate(lab.terminal);
    expect(lab.current()).toBeNull();
    expect(lab.shown()).toEqual([]);
  });

  it('is replaced by the previous panel when it is selected while disabled', async () => {
    const lab = await createLab();
    lab.install();
    await lab.activate(lab.terminal);
    lab.select('git');

    await lab.commands.execute(TOC_COMMAND_ID);

    expect(lab.shown()).toEqual(['git']);
    await lab.activate(lab.notebook);
    expect(lab.shown()).toEqual(['git']);
  });

  it('still returns after it was selected while disabled', async () => {
    const lab = await createLab();
    lab.select(TOC_PANEL_ID);
    lab.install();
    await lab.activate(lab.terminal);

    lab.select(TOC_PANEL_ID);
    expect(lab.shown()).toEqual(['filebrowser']);

    await lab.activate(lab.notebook);
    expect(lab.shown()).toEqual([TOC_PANEL_ID]);
  });

  it('is replaced by the first other panel when a collapsed sidebar expands to it', async () => {
    const lab = await createLab();
    lab.select(TOC_PANEL_ID);
    lab.install();
    lab.shell.collapseLeft();
    await lab.activate(lab.terminal);

    lab.shell.expandLeft();

    expect(lab.shown()).toEqual(['filebrowser']);
  });

  it('collapses the right sidebar it is alone in and returns there', async () => {
    const lab = await createLab([TOC_PANEL_ID], 'right');
    lab.select(TOC_PANEL_ID);
    lab.install();

    await lab.activate(lab.terminal);
    expect(lab.shown()).toEqual([]);
    lab.shell.expandRight();
    expect(lab.shown()).toEqual([]);

    await lab.activate(lab.notebook);
    expect(lab.shown()).toEqual([TOC_PANEL_ID]);
  });

  it('is replaced by another panel of the right sidebar', async () => {
    const lab = await createLab(PANELS, 'right');
    lab.select(TOC_PANEL_ID);
    lab.install();

    await lab.activate(lab.terminal);

    expect(lab.shown()).toEqual(['filebrowser']);
  });
});

describe('saved layout', () => {
  it.each(['left', 'right'] as const)(
    'names the table of contents while it is replaced on the %s',
    async side => {
      const lab = await createLab(PANELS, side);
      lab.select(TOC_PANEL_ID);
      const stock = lab.shell.saveLayout()[`${side}Area`];
      lab.install();

      await lab.activate(lab.terminal);

      expect(lab.shown()).toEqual(['filebrowser']);
      expect(lab.shell.saveLayout()[`${side}Area`]).toEqual(stock);
    }
  );

  it('names the table of contents while its sidebar has no other panel', async () => {
    const lab = await createLab([TOC_PANEL_ID], 'right');
    lab.select(TOC_PANEL_ID);
    lab.install();

    await lab.activate(lab.terminal);

    expect(lab.shown()).toEqual([]);
    expect(lab.saved()).toEqual({ collapsed: false, current: TOC_PANEL_ID });
  });

  it('names the table of contents in the save its replacement triggers', async () => {
    const lab = await createLab();
    lab.select(TOC_PANEL_ID);
    lab.install();
    // The application saves the layout on this signal.
    const saved = new Promise(resolve => {
      lab.shell.layoutModified.connect(() => {
        if (lab.shown()[0] === 'filebrowser') {
          resolve(lab.saved().current);
        }
      });
    });

    await lab.activate(lab.terminal);

    expect(await saved).toBe(TOC_PANEL_ID);
  });

  it('names the panel the user chose', async () => {
    const lab = await createLab();
    lab.select(TOC_PANEL_ID);
    lab.install();
    await lab.activate(lab.terminal);

    lab.select('running');

    expect(lab.saved()).toEqual({ collapsed: false, current: 'running' });
  });

  it('holds a collapsed sidebar after the user collapsed it', async () => {
    const lab = await createLab();
    lab.select(TOC_PANEL_ID);
    lab.install();
    await lab.activate(lab.terminal);

    lab.shell.collapseLeft();

    expect(lab.saved()).toEqual({ collapsed: true, current: null });
  });

  it('returns the table of contents after a reload on an ineligible tab', async () => {
    const before = await createLab();
    before.select(TOC_PANEL_ID);
    before.install();
    await before.activate(before.terminal);
    const { current } = before.saved();

    // The new page: the shell restores the saved panel, then the patch runs.
    const lab = await createLab();
    await lab.activate(lab.terminal);
    (lab.shell as any)._leftHandler.rehydrate({
      visible: true,
      currentWidget: lab.title(current!).owner
    });
    lab.install();
    expect(lab.shown()).toEqual(['filebrowser']);

    await lab.activate(lab.notebook);
    expect(lab.shown()).toEqual([TOC_PANEL_ID]);
  });
});

describe('table of contents command', () => {
  it('is disabled only while the icon is disabled', async () => {
    const lab = await createLab();
    const changed = jest.fn();
    lab.install();
    lab.commands.commandChanged.connect((_, args) => changed(args.id));
    expect(lab.commands.isEnabled(TOC_COMMAND_ID)).toBe(true);

    await lab.activate(lab.terminal);
    expect(lab.commands.isEnabled(TOC_COMMAND_ID)).toBe(false);
    expect(changed.mock.calls).toEqual([[TOC_COMMAND_ID]]);

    await lab.activate(lab.notebook);
    expect(lab.commands.isEnabled(TOC_COMMAND_ID)).toBe(true);
    expect(changed).toHaveBeenCalledTimes(2);
  });

  it.each(['left', 'right'] as const)(
    'that toggles a panel by index is disabled only for the disabled icon on the %s',
    async side => {
      const lab = await createLab(PANELS, side);
      const other = side === 'left' ? 'right' : 'left';
      const index = PANELS.indexOf(TOC_PANEL_ID);
      lab.commands.addCommand(TOGGLE_COMMAND_ID, { execute: () => undefined });
      lab.install();
      const enabled = (args?: any) =>
        lab.commands.isEnabled(TOGGLE_COMMAND_ID, args);
      expect(enabled({ side, index })).toBe(true);

      await lab.activate(lab.terminal);
      expect(enabled({ side, index })).toBe(false);
      expect(enabled({ side, index: `${index}` })).toBe(false);
      expect(enabled({ side, index: index + 1 })).toBe(true);
      expect(enabled({ side, index: `${index - 1}` })).toBe(true);
      expect(enabled({ side, index: 99 })).toBe(true);
      expect(enabled({ side: other, index })).toBe(true);
      expect(enabled({ side: 'main', index })).toBe(true);
      expect(enabled({ side })).toBe(true);
      expect(enabled({ index })).toBe(true);
      expect(enabled()).toBe(true);
    }
  );

  it('leaves other commands and their arguments stock', async () => {
    const lab = await createLab();
    const isEnabled = jest.fn((args: any) => args.on === true);
    lab.commands.addCommand('other:command', {
      execute: () => undefined,
      isEnabled
    });
    lab.install();
    await lab.activate(lab.terminal);

    expect(lab.commands.isEnabled('other:command', { on: true })).toBe(true);
    expect(lab.commands.isEnabled('other:command', { on: false })).toBe(false);
    expect(lab.commands.isEnabled('other:command')).toBe(false);
  });
});

describe('press on the table of contents icon', () => {
  it.each([null, 'running'])(
    'changes nothing while it is disabled and the open panel is %s',
    async open => {
      const lab = await createLab();
      lab.install();
      await lab.activate(lab.terminal);
      lab.select(open);
      const changed = jest.fn();
      lab.bar.currentChanged.connect(changed);

      for (const button of [0, 1]) {
        expect(lab.pointer(TOC_PANEL_ID, button).defaultPrevented).toBe(true);
      }
      expect(document.activeElement).toBe(lab.terminal.node);
      for (const key of ['Enter', ' ']) {
        expect(lab.key(TOC_PANEL_ID, key).defaultPrevented).toBe(true);
      }

      expect(changed).not.toHaveBeenCalled();
      expect(lab.current()).toBe(open);
    }
  );

  it('opens and collapses the panel while it is enabled', async () => {
    const lab = await createLab();
    lab.install();

    lab.pointer(TOC_PANEL_ID);
    expect(lab.shown()).toEqual([TOC_PANEL_ID]);
    lab.pointer(TOC_PANEL_ID);
    expect(lab.shown()).toEqual([]);

    for (const key of ['Enter', ' ']) {
      lab.select('git');
      lab.key(TOC_PANEL_ID, key);
      expect(lab.shown()).toEqual([TOC_PANEL_ID]);
    }
  });

  it('leaves the other icons stock while it is disabled', async () => {
    const lab = await createLab();
    lab.install();
    await lab.activate(lab.terminal);

    lab.pointer('running');
    expect(lab.shown()).toEqual(['running']);
    lab.pointer('running');
    expect(lab.shown()).toEqual([]);

    for (const key of ['Enter', ' ']) {
      lab.select('git');
      lab.key('running', key);
      expect(lab.shown()).toEqual(['running']);
    }
  });

  it('passes the right button and the arrow keys on while it is disabled', async () => {
    const lab = await createLab();
    const stock = jest.spyOn(lab.bar, 'handleEvent');
    lab.install();
    await lab.activate(lab.terminal);

    const press = lab.pointer(TOC_PANEL_ID, 2);
    expect(press.defaultPrevented).toBe(false);
    expect(stock).toHaveBeenLastCalledWith(press);

    lab.key('running', 'ArrowDown');
    expect(document.activeElement).toBe(lab.tab(TOC_PANEL_ID));
    lab.key(TOC_PANEL_ID, 'ArrowDown');
    expect(document.activeElement).toBe(lab.tab('git'));
  });
});

describe('installTocVisibilityFix', () => {
  it('does not install twice', async () => {
    const lab = await createLab();
    expect(lab.install()).toBe(true);
    const { isEnabled } = lab.commands;
    const { handleEvent } = lab.bar;

    expect(lab.install()).toBe(false);

    expect(lab.commands.isEnabled).toBe(isEnabled);
    expect(lab.bar.handleEvent).toBe(handleEvent);
  });

  it.each(['_leftHandler', '_rightHandler'])(
    'installs nothing when %s is missing or has no side bar or dehydrate',
    async name => {
      const lab = await createLab();
      const { isEnabled } = lab.commands;
      const { sideBar } = (lab.shell as any)[name];
      for (const handler of [undefined, {}, { sideBar }]) {
        const shell = {
          _leftHandler: (lab.shell as any)._leftHandler,
          _rightHandler: (lab.shell as any)._rightHandler,
          [name]: handler
        };

        expect(
          installTocVisibilityFix(lab.commands, shell as any, lab.tracker)
        ).toBe(false);
      }
      expect(lab.commands.isEnabled).toBe(isEnabled);
      expect((lab.commands as any)[PATCH_MARKER]).toBeUndefined();
    }
  );
});

describe('table of contents visibility switch', () => {
  it('registers the switch with default true', () => {
    const schema = require('../../schema/plugin.json');

    expect(schema.properties[SWITCH_KEY]).toBeDefined();
    expect(schema.properties[SWITCH_KEY].type).toBe('boolean');
    expect(schema.properties[SWITCH_KEY].default).toBe(true);
  });
});

describe('table of contents visibility plugin', () => {
  it('changes nothing when the switch is off', async () => {
    const lab = await createLab();
    const { isEnabled } = lab.commands;
    await lab.activate(lab.terminal);

    await plugin.activate(
      {
        commands: lab.commands,
        restored: Promise.resolve()
      } as unknown as JupyterFrontEnd,
      lab.shell,
      lab.tracker,
      createRegistry(false)
    );
    await settle();

    expect(lab.commands.isEnabled).toBe(isEnabled);
    expect((lab.commands as any)[PATCH_MARKER]).toBeUndefined();
    expect(lab.title(TOC_PANEL_ID).className).toBe('');
  });

  it('evaluates the active tab after the layout is restored', async () => {
    const lab = await createLab();
    await lab.activate(lab.terminal);
    let restore: () => void = () => undefined;
    const restored = new Promise<void>(resolve => {
      restore = resolve;
    });

    await plugin.activate(
      { commands: lab.commands, restored } as unknown as JupyterFrontEnd,
      lab.shell,
      lab.tracker,
      createRegistry(true)
    );
    await settle();
    expect(lab.title(TOC_PANEL_ID).className).toBe('');

    restore();
    await settle();
    expect(lab.title(TOC_PANEL_ID).className).toBe(DISABLED_CLASS);
  });
});
