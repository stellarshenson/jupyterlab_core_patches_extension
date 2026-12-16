import {
  JupyterFrontEnd,
  JupyterFrontEndPlugin
} from '@jupyterlab/application';

import { PathExt } from '@jupyterlab/coreutils';

import { IRecentsManager } from '@jupyterlab/docmanager';

import { ISettingRegistry } from '@jupyterlab/settingregistry';

import { isPatchEnabled } from '../patches';

/**
 * The marker set on the command registry before the label wrapper is
 * installed. A second install call reads it and returns `false`, so a
 * duplicated package cannot wrap the stock method twice.
 */
export const PATCH_MARKER = '__reopenLabelFixPatched';

/**
 * The switch key in the shared settings schema.
 */
export const SWITCH_KEY = 'jupyterlab_reopen_label_fix';

/**
 * The core command whose label names the last closed document.
 */
export const REOPEN_COMMAND_ID = 'recentmenu:reopen-last';

/**
 * The longest file name the Reopen label shows before it is shortened.
 */
export const MAX_NAME_LENGTH = 48;

/**
 * Shorten the file name in a document path to at most `maxLength` code points.
 *
 * Only the last path segment is kept, so the result never contains a directory
 * part. A name within the limit is returned whole. A longer name keeps its
 * first and last code points around a single ellipsis, with the code points
 * split evenly between head and tail so the extension stays in the tail.
 *
 * @param path - The document path whose file name is shortened
 * @param maxLength - The longest name returned unchanged, in code points; 48 by default
 * @returns The file name, at most `maxLength` code points long
 */
export function shortenReopenLabel(
  path: string,
  maxLength: number = MAX_NAME_LENGTH
): string {
  const name = PathExt.basename(path);
  const chars = Array.from(name);
  if (chars.length <= maxLength) {
    return name;
  }
  const head = Math.ceil((maxLength - 1) / 2);
  const tail = Math.floor((maxLength - 1) / 2);
  return (
    chars.slice(0, head).join('') +
    '…' +
    chars.slice(chars.length - tail).join('')
  );
}

/**
 * Wrap `commands.label` so the Reopen command shows only the file name of the
 * last closed document.
 *
 * The original label runs first, so the stock translated prefix and the
 * no-recents label are kept. Only when the command is `recentmenu:reopen-last`,
 * the last closed path is a non-empty string and the original label ends with
 * that exact path is the trailing path replaced by its shortened file name.
 * Every other call returns the original label unchanged.
 *
 * @param commands - The command registry whose `label` method is wrapped
 * @param recentsManager - The recents manager that holds the closed documents
 * @returns `true` when the wrapper was installed, `false` when the registry
 * already carries {@link PATCH_MARKER}
 */
export function installReopenLabelFix(
  commands: any,
  recentsManager: IRecentsManager | null
): boolean {
  if (commands[PATCH_MARKER]) {
    return false;
  }
  commands[PATCH_MARKER] = true;
  const originalLabel = commands.label.bind(commands);
  commands.label = (id: string, args: any = {}) => {
    const label = originalLabel(id, args);
    if (id !== REOPEN_COMMAND_ID) {
      return label;
    }
    const path = recentsManager?.recentlyClosed?.[0]?.path;
    if (
      typeof path !== 'string' ||
      path.length === 0 ||
      !label.endsWith(path)
    ) {
      return label;
    }
    const name = shortenReopenLabel(path);
    if (name.length === 0) {
      return label;
    }
    return label.slice(0, label.length - path.length) + name;
  };
  return true;
}

/**
 * Initialization data for the reopen label patch.
 */
const plugin: JupyterFrontEndPlugin<void> = {
  id: '@stellarshenson/jupyterlab-core-patches-extension:reopen-label',
  description:
    'Shortens the tab context menu Reopen entry to the file name so a nested path does not stretch the menu',
  autoStart: true,
  optional: [ISettingRegistry, IRecentsManager],
  activate: async (
    app: JupyterFrontEnd,
    settingRegistry: ISettingRegistry | null,
    recentsManager: IRecentsManager | null
  ): Promise<void> => {
    if (!(await isPatchEnabled(settingRegistry, SWITCH_KEY))) {
      return;
    }

    console.log(
      'JupyterLab extension jupyterlab_reopen_label_fix is activated!'
    );

    installReopenLabelFix(app.commands, recentsManager);
  }
};

export default plugin;
