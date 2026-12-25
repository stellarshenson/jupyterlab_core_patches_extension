import {
  JupyterFrontEnd,
  JupyterFrontEndPlugin
} from '@jupyterlab/application';

import { ISettingRegistry } from '@jupyterlab/settingregistry';

import { ITerminalTracker } from '@jupyterlab/terminal';

import { CORE_PATCHES_ID, isPatchEnabled } from '../patches';

// Activation connects to the tracker before the first terminal is restored.
// eslint-disable-next-line jupyter/prefer-lazy-imports
import { registerCprEscape } from './terminal-session';

/**
 * The switch key in the shared settings schema.
 */
const SWITCH_KEY = 'jupyterlab_terminal_cpr_escape_fix';

/**
 * The option that lets a background terminal be redrawn at its real size when
 * its tab is first shown. The source read it from its own plugin schema; the
 * port reads it from the shared schema.
 */
const REDRAW_OPTION = 'redrawBackgroundTerminals';

/**
 * Frontend part of the CPR filter extension.
 *
 * The filtering of terminal query responses happens server-side in
 * `jupyter_server_terminals`. This plugin handles terminals whose xterm is not
 * opened yet (a background tab after a page load): such a terminal sends no
 * size to the server; at its first show the widget sends the fitted size and,
 * for a session that was running when the page loaded, the hold steps the PTY
 * once, so the running program repaints at it, except after a complete replay.
 *
 * The plugin also reconnects a terminal that JupyterLab gave up on after 7
 * failed retries: when the page becomes visible again, when the browser fires
 * `online`, and when the user types into that terminal.
 *
 * The plugin registers this part on the shared terminal-session module, which
 * also serves the restore terminals patch.
 */
const plugin: JupyterFrontEndPlugin<void> = {
  id: '@stellarshenson/jupyterlab-core-patches-extension:terminal-cpr-escape',
  description:
    'Fix CPR escape sequences in idle terminal reconnections, redraw background terminals at their real size when first shown, reconnect a terminal that lost its connection when the page is shown, the network returns or the user types, and repaint a shown or reconnected terminal at its fitted size',
  autoStart: true,
  optional: [ITerminalTracker, ISettingRegistry],
  activate: async (
    app: JupyterFrontEnd,
    tracker: ITerminalTracker | null,
    settingRegistry: ISettingRegistry | null
  ): Promise<void> => {
    if (!(await isPatchEnabled(settingRegistry, SWITCH_KEY))) {
      return;
    }

    console.log(
      'JupyterLab extension jupyterlab_terminal_cpr_escape_fix is activated!'
    );
    if (!tracker) {
      return;
    }

    let settings: ISettingRegistry.ISettings | null = null;
    if (settingRegistry) {
      settingRegistry
        .load(CORE_PATCHES_ID)
        .then(loaded => {
          settings = loaded;
        })
        .catch(reason => {
          console.error(
            'Failed to load settings for jupyterlab_terminal_cpr_escape_fix.',
            reason
          );
        });
    }
    /**
     * Read `redrawBackgroundTerminals` at each decision. True until the
     * settings load, as in the source.
     */
    const isEnabled = () =>
      settings === null || (settings.get(REDRAW_OPTION).composite as boolean);

    const terminals = app.serviceManager.terminals;
    /**
     * Sessions running when the page loaded that have stayed in the running
     * list since. The page started every other session new: its program has
     * drawn nothing at an older size, so it gets the fitted size and no step.
     */
    let restored = new Set<string>();
    terminals.ready
      .then(() => {
        restored = new Set(Array.from(terminals.running(), ({ name }) => name));
      })
      // Rejects when the server has terminals turned off; no terminal opens.
      .catch(() => undefined);
    terminals.runningChanged.connect((_, models) => {
      const names = models.map(({ name }) => name);
      restored = new Set([...restored].filter(name => names.includes(name)));
    });

    registerCprEscape(tracker, {
      isEnabled,
      isRestored: name => restored.has(name)
    });
  }
};

export default plugin;
