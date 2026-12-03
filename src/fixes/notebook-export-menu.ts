import {
  JupyterFrontEnd,
  JupyterFrontEndPlugin
} from '@jupyterlab/application';

import { IFileMenu, IMainMenu } from '@jupyterlab/mainmenu';

import { INotebookTracker, NotebookPanel } from '@jupyterlab/notebook';

import { ISettingRegistry } from '@jupyterlab/settingregistry';

import { Menu } from '@lumino/widgets';

import { isPatchEnabled } from '../patches';

/**
 * The window key that records an active patch. A second activation reads it
 * and returns, so a duplicated package cannot connect a second set of
 * handlers over the same menu items.
 */
export const PATCH_MARKER = '__jp_notebook_export_menu_fix__';

/**
 * The switch key in the shared settings schema.
 */
export const SWITCH_KEY = 'jupyterlab_notebook_export_menu_fix';

/**
 * The id of the core File menu submenu that lists the notebook export
 * formats.
 */
export const EXPORT_SUBMENU_ID = 'jp-mainmenu-file-notebookexport';

/**
 * The File menu surface this patch calls. `IFileMenu` exposes the item list;
 * the `RankedMenu` instance behind the token also carries the `Widget` update
 * method that re-renders an open menu.
 */
interface IFileMenuWithUpdate extends IFileMenu {
  update(): void;
}

/**
 * Set the notebook export submenu and its two divider items visible or
 * hidden.
 *
 * The submenu is found by its core schema id. The neighbours are taken by
 * position and changed only when each is a separator, because core gives the
 * separators no id of their own. A missing submenu returns without a write
 * and without a menu update, so a later JupyterLab that renames the submenu
 * leaves the stock menu.
 *
 * `MenuItem.isVisible` is a prototype getter with no setter, so a plain
 * assignment throws. An own data property defined on the item shadows the
 * getter and is configurable, which keeps the item writable on the next
 * update.
 *
 * @param mainMenu - The application main menu that holds the File menu
 * @param notebookTracker - The tracker whose size decides visibility
 */
export function updateNotebookExportMenu(
  mainMenu: IMainMenu,
  notebookTracker: INotebookTracker
): void {
  const fileMenu = mainMenu.fileMenu as IFileMenuWithUpdate;
  const items = fileMenu.items;
  const index = items.findIndex(
    item =>
      item.type === 'submenu' &&
      item.submenu !== null &&
      item.submenu.id === EXPORT_SUBMENU_ID
  );
  if (index === -1) {
    return;
  }

  const visible = notebookTracker.size > 0;
  const targets: Menu.IItem[] = [items[index]];
  const before = items[index - 1];
  if (before && before.type === 'separator') {
    targets.push(before);
  }
  const after = items[index + 1];
  if (after && after.type === 'separator') {
    targets.push(after);
  }
  targets.forEach(item => {
    Object.defineProperty(item, 'isVisible', {
      value: visible,
      configurable: true
    });
  });
  fileMenu.update();
}

/**
 * Initialization data for the notebook export menu patch.
 */
const plugin: JupyterFrontEndPlugin<void> = {
  id: '@stellarshenson/jupyterlab-core-patches-extension:notebook-export-menu',
  description:
    'Hides the File menu Save and Export Notebook As submenu and its dividers while no notebook is open',
  autoStart: true,
  requires: [IMainMenu, INotebookTracker],
  optional: [ISettingRegistry],
  activate: async (
    _app: JupyterFrontEnd,
    mainMenu: IMainMenu,
    notebookTracker: INotebookTracker,
    settingRegistry: ISettingRegistry | null
  ): Promise<void> => {
    if (!(await isPatchEnabled(settingRegistry, SWITCH_KEY))) {
      return;
    }

    // A second activation would connect a second set of handlers over the
    // same menu items.
    if ((window as any)[PATCH_MARKER]) {
      return;
    }
    (window as any)[PATCH_MARKER] = true;

    // Panels this activation watches. A panel is watched once across the
    // activation scan and widgetAdded.
    const watched = new WeakSet<NotebookPanel>();

    const watchPanel = (panel: NotebookPanel): void => {
      if (watched.has(panel)) {
        return;
      }
      watched.add(panel);
      // The tracker drops a disposed panel from its pool, so the update waits
      // one microtask for the tracker size to reflect the close.
      panel.disposed.connect(() => {
        Promise.resolve().then(() => {
          updateNotebookExportMenu(mainMenu, notebookTracker);
        });
      });
    };

    // Panels restored with the workspace are already in the tracker when the
    // plugin activates.
    notebookTracker.forEach(watchPanel);
    notebookTracker.widgetAdded.connect((_tracker, panel) => {
      watchPanel(panel);
      updateNotebookExportMenu(mainMenu, notebookTracker);
    });

    updateNotebookExportMenu(mainMenu, notebookTracker);
  }
};

export default plugin;
