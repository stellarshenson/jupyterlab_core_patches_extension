import type { JupyterFrontEnd } from '@jupyterlab/application';
import { IMainMenu } from '@jupyterlab/mainmenu';
import { INotebookTracker } from '@jupyterlab/notebook';
import type { ISettingRegistry } from '@jupyterlab/settingregistry';

import { CommandRegistry } from '@lumino/commands';
import { Menu } from '@lumino/widgets';

import plugin, {
  EXPORT_SUBMENU_ID,
  PATCH_MARKER,
  SWITCH_KEY,
  updateNotebookExportMenu
} from '../fixes/notebook-export-menu';

// The build's tsconfig carries only the jest globals; require reads the
// shipped schema without pulling in the Node type package.
declare function require(id: string): any;

/**
 * A File menu stand-in holding a separator, a submenu and a separator, and
 * the main menu that exposes it.
 *
 * @param submenuId - The id of the middle submenu
 * @returns The fake main menu, the real File menu and its items
 */
function createFileMenu(submenuId: string = EXPORT_SUBMENU_ID): {
  mainMenu: IMainMenu;
  menu: Menu;
  items: ReadonlyArray<Menu.IItem>;
} {
  const commands = new CommandRegistry();
  const menu = new Menu({ commands });
  const submenu = new Menu({ commands });
  submenu.id = submenuId;
  menu.addItem({ type: 'separator' });
  menu.addItem({ type: 'submenu', submenu });
  menu.addItem({ type: 'separator' });
  return {
    mainMenu: { fileMenu: menu } as unknown as IMainMenu,
    menu,
    items: menu.items
  };
}

/**
 * A notebook tracker stand-in whose size the test sets through `setSize`.
 */
function createTracker(size: number): {
  tracker: INotebookTracker;
  setSize(next: number): void;
} {
  const state = { size };
  return {
    tracker: state as unknown as INotebookTracker,
    setSize(next: number): void {
      state.size = next;
    }
  };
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

describe('updateNotebookExportMenu', () => {
  it('hides the submenu and both dividers when the tracker is empty', () => {
    const { mainMenu, items } = createFileMenu();

    updateNotebookExportMenu(mainMenu, createTracker(0).tracker);

    expect(items[0].isVisible).toBe(false);
    expect(items[1].isVisible).toBe(false);
    expect(items[2].isVisible).toBe(false);
  });

  it('leaves a command item before the submenu visible when the tracker is empty', () => {
    const commands = new CommandRegistry();
    commands.addCommand('test:export', { execute: () => undefined });
    const menu = new Menu({ commands });
    const submenu = new Menu({ commands });
    submenu.id = EXPORT_SUBMENU_ID;
    menu.addItem({ type: 'separator' });
    menu.addItem({ type: 'command', command: 'test:export' });
    menu.addItem({ type: 'submenu', submenu });
    menu.addItem({ type: 'separator' });
    const mainMenu = { fileMenu: menu } as unknown as IMainMenu;
    const items = menu.items;

    updateNotebookExportMenu(mainMenu, createTracker(0).tracker);

    // Only the item next to the submenu is a target; the command item before
    // the submenu and the leading separator keep their stock value.
    expect(items[0].isVisible).toBe(true);
    expect(items[1].isVisible).toBe(true);
    expect(items[2].isVisible).toBe(false);
    expect(items[3].isVisible).toBe(false);
  });

  it('shows the submenu and both dividers when the tracker holds a notebook', () => {
    const { mainMenu, items } = createFileMenu();

    updateNotebookExportMenu(mainMenu, createTracker(1).tracker);

    expect(items[0].isVisible).toBe(true);
    expect(items[1].isVisible).toBe(true);
    expect(items[2].isVisible).toBe(true);
  });

  it('returns without a menu update when the submenu is absent', () => {
    const { mainMenu, menu, items } = createFileMenu('some-other-submenu');
    const update = jest.spyOn(menu, 'update');

    updateNotebookExportMenu(mainMenu, createTracker(0).tracker);

    expect(update).not.toHaveBeenCalled();
    expect(items[0].isVisible).toBe(true);
    expect(items[1].isVisible).toBe(true);
    expect(items[2].isVisible).toBe(true);
  });

  it('reads the tracker size on every call', () => {
    const { mainMenu, menu, items } = createFileMenu();
    const { tracker, setSize } = createTracker(0);
    const update = jest.spyOn(menu, 'update');

    updateNotebookExportMenu(mainMenu, tracker);
    expect(items[1].isVisible).toBe(false);

    setSize(1);
    updateNotebookExportMenu(mainMenu, tracker);

    expect(items[1].isVisible).toBe(true);
    expect(update).toHaveBeenCalledTimes(2);
  });
});

describe('notebook export menu switch', () => {
  it('registers the switch with default true', () => {
    const schema = require('../../schema/plugin.json');

    expect(schema.properties[SWITCH_KEY]).toBeDefined();
    expect(schema.properties[SWITCH_KEY].type).toBe('boolean');
    expect(schema.properties[SWITCH_KEY].default).toBe(true);
  });
});

describe('notebook export menu plugin', () => {
  beforeEach(() => {
    delete (window as any)[PATCH_MARKER];
  });

  afterEach(() => {
    delete (window as any)[PATCH_MARKER];
  });

  it('does not mark the window when the switch is off', async () => {
    const { mainMenu } = createFileMenu();

    await plugin.activate!(
      {} as JupyterFrontEnd,
      mainMenu,
      createTracker(0).tracker,
      createRegistry(false)
    );

    expect((window as any)[PATCH_MARKER]).toBeUndefined();
  });

  it('is a no-op when the marker is already set', async () => {
    (window as any)[PATCH_MARKER] = true;
    const { mainMenu, items } = createFileMenu();

    await plugin.activate!(
      {} as JupyterFrontEnd,
      mainMenu,
      createTracker(0).tracker,
      createRegistry(true)
    );

    expect((window as any)[PATCH_MARKER]).toBe(true);
    expect(items[1].isVisible).toBe(true);
  });
});
