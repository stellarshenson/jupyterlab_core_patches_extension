import {
  ILabShell,
  JupyterFrontEnd,
  JupyterFrontEndPlugin
} from '@jupyterlab/application';

import { ISettingRegistry } from '@jupyterlab/settingregistry';

import { ITableOfContentsTracker } from '@jupyterlab/toc';

import { TabBar, Title, Widget } from '@lumino/widgets';

import { isPatchEnabled, PATCH_CLASS_PREFIX } from '../patches';

/**
 * The marker set on the command registry before the patch is installed. A
 * second install call reads it and returns `false`, so a duplicated package
 * cannot install the patch twice.
 */
export const PATCH_MARKER = '__tocVisibilityFixPatched';

/**
 * The switch key in the shared settings schema.
 */
export const SWITCH_KEY = 'jupyterlab_toc_visibility_fix';

/**
 * The id of the core table of contents panel.
 */
export const TOC_PANEL_ID = 'table-of-contents';

/**
 * The core command that shows the table of contents panel.
 */
export const TOC_COMMAND_ID = 'toc:show-panel';

/**
 * The core command that shows or collapses the sidebar panel at one index.
 */
export const TOGGLE_COMMAND_ID = 'application:toggle-sidebar-widget';

/**
 * The class on the panel title while the icon is disabled. The stylesheet
 * `style/toc-visibility.css` dims the icon through it.
 */
export const DISABLED_CLASS = PATCH_CLASS_PREFIX + 'toc-disabled';

/**
 * Disable the table of contents icon and replace its open panel while the
 * active tab has no table of contents model.
 *
 * The state is evaluated once during this call and then on every
 * `shell.currentChanged`. The icon stays in its position, so no sidebar icon
 * moves and the saved sidebar order stays stock. While another panel replaces
 * the open table of contents, the saved layout names the table of contents as
 * the open panel, so it also returns after a page reload. Panels are changed
 * through `TabBar.currentTitle`, because `shell.activateById` moves keyboard
 * focus into the sidebar.
 *
 * @param commands - The command registry whose `isEnabled` method is wrapped
 * @param shell - The lab shell that owns the two sidebars
 * @param tracker - The stock tracker that holds one model per eligible widget
 * @returns `true` when the patch was installed, `false` when a private sidebar
 * member is missing or the registry already carries {@link PATCH_MARKER}
 */
export function installTocVisibilityFix(
  commands: JupyterFrontEnd['commands'],
  shell: ILabShell,
  tracker: ITableOfContentsTracker
): boolean {
  const { _leftHandler, _rightHandler } = shell as any;
  const handlers = [_leftHandler, _rightHandler];
  if (
    handlers.some(handler => !handler?.sideBar || !handler.dehydrate) ||
    (commands as any)[PATCH_MARKER]
  ) {
    return false;
  }
  (commands as any)[PATCH_MARKER] = true;
  const bars: TabBar<Widget>[] = handlers.map(handler => handler.sideBar);

  // True while the active tab has no table of contents model.
  let disabled = false;
  // True while the patch shows another panel in place of the open table of
  // contents.
  let replaced = false;

  const isToc = (title: Title<Widget>) => title.owner.id === TOC_PANEL_ID;
  const firstOther = (bar: TabBar<Widget>) =>
    bar.titles.find(title => !isToc(title)) ?? null;

  const update = () => {
    const widget = shell.currentWidget;
    const wasDisabled = disabled;
    disabled = !widget || !tracker.get(widget);
    for (const bar of bars) {
      const toc = bar.titles.find(isToc);
      if (!toc) {
        continue;
      }
      const classes = toc.className.replace(DISABLED_CLASS, '').trim();
      toc.className = disabled
        ? `${classes} ${DISABLED_CLASS}`.trim()
        : classes;
      if (disabled && bar.currentTitle === toc) {
        bar.currentTitle = firstOther(bar);
        // After the assignment, because the handler below clears the flag.
        replaced = true;
      } else if (!disabled && replaced) {
        bar.currentTitle = toc;
      }
    }
    if (disabled !== wasDisabled) {
      commands.notifyCommandChanged(TOC_COMMAND_ID);
    }
  };

  for (const bar of bars) {
    bar.currentChanged.connect((_, { currentTitle, previousTitle }) => {
      if (disabled && currentTitle && isToc(currentTitle)) {
        // Ctrl+B or another extension selected the disabled tab.
        const wasReplaced = replaced;
        bar.currentTitle = previousTitle ?? firstOther(bar);
        replaced = wasReplaced;
      } else if (bar.titles.some(isToc)) {
        replaced = false;
      }
    });
    // Both bars share one renderer. The attribute follows the class of the
    // title, so a second wrapper around the first gives the same result.
    const renderer = bar.renderer as TabBar.Renderer;
    const createTabARIA = renderer.createTabARIA.bind(renderer);
    renderer.createTabARIA = data => ({
      ...createTabARIA(data),
      ...(data.title.className.includes(DISABLED_CLASS) && {
        'aria-disabled': 'true'
      })
    });
    // The bar is its own DOM listener, so a replaced handleEvent still runs
    // after the activity bar moves and attaches its listeners again.
    const handleEvent = bar.handleEvent.bind(bar);
    bar.handleEvent = (event: Event) => {
      const { type, button, key, target } = event as PointerEvent &
        KeyboardEvent;
      const selects =
        type === 'pointerdown'
          ? button < 2
          : type === 'keydown' && (key === 'Enter' || key === ' ');
      if (
        disabled &&
        selects &&
        (target as Element).closest(`[data-id="${TOC_PANEL_ID}"]`)
      ) {
        // Without this the press moves keyboard focus to the icon.
        event.preventDefault();
        return;
      }
      handleEvent(event);
    };
  }

  for (const handler of handlers) {
    const dehydrate = handler.dehydrate.bind(handler);
    handler.dehydrate = () => {
      const toc = replaced && handler.sideBar.titles.find(isToc);
      return {
        ...dehydrate(),
        ...(toc && { collapsed: false, currentWidget: toc.owner })
      };
    };
  }

  const isEnabled = commands.isEnabled.bind(commands);
  commands.isEnabled = (id, args) => {
    const side = args?.side;
    const opensToc =
      id === TOC_COMMAND_ID ||
      (id === TOGGLE_COMMAND_ID &&
        (side === 'left' || side === 'right') &&
        Array.from(shell.widgets(side))[parseInt(`${args!.index}`, 10)]?.id ===
          TOC_PANEL_ID);
    return !(disabled && opensToc) && isEnabled(id, args);
  };

  shell.currentChanged.connect(update);
  update();
  return true;
}

/**
 * Initialization data for the table of contents visibility patch.
 */
const plugin: JupyterFrontEndPlugin<void> = {
  id: '@stellarshenson/jupyterlab-core-patches-extension:toc-visibility',
  description:
    'Disables the table of contents icon and replaces its open panel while the active tab is not a file with a table of contents',
  autoStart: true,
  requires: [ILabShell, ITableOfContentsTracker],
  optional: [ISettingRegistry],
  activate: async (
    app: JupyterFrontEnd,
    shell: ILabShell,
    tracker: ITableOfContentsTracker,
    settingRegistry: ISettingRegistry | null
  ): Promise<void> => {
    if (!(await isPatchEnabled(settingRegistry, SWITCH_KEY))) {
      return;
    }

    console.log(
      'JupyterLab extension jupyterlab_toc_visibility_fix is activated!'
    );

    // Not awaited, so the activation does not wait for the layout restore.
    void app.restored.then(() => {
      installTocVisibilityFix(app.commands, shell, tracker);
    });
  }
};

export default plugin;
