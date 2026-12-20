import { expect, IJupyterLabPageFixture, test } from '@jupyterlab/galata';

import type { Locator } from '@playwright/test';

/**
 * The switch key in the shared settings schema.
 */
const SWITCH_KEY = 'jupyterlab_toc_visibility_fix';

/**
 * The id of the core table of contents panel.
 */
const TOC = 'table-of-contents';

test.use({ autoGoto: false });

/**
 * Wait until the application activated its plugins and restored the layout.
 * The patch evaluates the active tab for the first time after the restore.
 */
async function waitForApp(page: IJupyterLabPageFixture): Promise<void> {
  await page.locator('#main').waitFor();
  await page.evaluate(async () => {
    const app = (window as any).jupyterapp;
    await app.started;
    await app.restored;
  });
}

/**
 * Reload the page. A reload that restores another tab shows no Launcher tab,
 * and the galata readiness check waits for one, so that check is skipped.
 */
async function reloadLab(page: IJupyterLabPageFixture): Promise<void> {
  await (page as any).reload({ waitForIsReady: false });
  await page.locator('#jupyterlab-splash').waitFor({ state: 'detached' });
  await waitForApp(page);
}

/**
 * Set one patch switch through the shared settings registry and reload, so
 * the activation gate reads the new value.
 */
async function setSwitch(
  page: IJupyterLabPageFixture,
  key: string,
  value: boolean
): Promise<void> {
  await page.evaluate(
    async ({ key, value }: { key: string; value: boolean }) => {
      const app = (window as any).jupyterapp;
      const manager = app.serviceManager.settings;
      const id = '@stellarshenson/jupyterlab-core-patches-extension:plugin';
      const plugin = await manager.fetch(id);
      const raw = JSON.parse(plugin.raw || '{}');
      raw[key] = value;
      await manager.save(id, JSON.stringify(raw));
    },
    { key, value }
  );
  await reloadLab(page);
}

/**
 * Make an open main-area tab the active tab, with keyboard focus in it.
 */
async function activate(
  page: IJupyterLabPageFixture,
  id: string
): Promise<void> {
  await page.evaluate((id: string) => {
    (window as any).jupyterapp.shell.activateById(id);
  }, id);
  await expect
    .poll(() =>
      page.evaluate(
        () => (window as any).jupyterapp.shell.currentWidget?.id as string
      )
    )
    .toBe(id);
}

/**
 * Create a notebook as the active tab and return its widget id.
 */
async function createNotebook(page: IJupyterLabPageFixture): Promise<string> {
  const id = await page.evaluate(async () => {
    const panel = await (window as any).jupyterapp.commands.execute(
      'notebook:create-new',
      { kernelName: 'python3' }
    );
    await panel.context.ready;
    return panel.id as string;
  });
  await activate(page, id);
  return id;
}

/**
 * Create a terminal as the active tab, wait until it has keyboard focus and
 * return its widget id.
 */
async function createTerminal(page: IJupyterLabPageFixture): Promise<string> {
  const id = await page.evaluate(async () => {
    const widget = await (window as any).jupyterapp.commands.execute(
      'terminal:create-new'
    );
    return widget.id as string;
  });
  await activate(page, id);
  // Scoped to this tab, because a reload can restore an earlier terminal.
  await expect(page.locator(`[id="${id}"] .xterm-helper-textarea`)).toBeFocused(
    { timeout: 20000 }
  );
  return id;
}

/**
 * Open a file with one factory as the active tab and return its widget id.
 */
async function openFile(
  page: IJupyterLabPageFixture,
  path: string,
  factory: string
): Promise<string> {
  const id = await page.evaluate(
    async ({ path, factory }: { path: string; factory: string }) => {
      const widget = await (window as any).jupyterapp.commands.execute(
        'docmanager:open',
        { path, factory }
      );
      await widget.context.ready;
      return widget.id as string;
    },
    { path, factory }
  );
  await activate(page, id);
  return id;
}

/**
 * One tab of the activity bars.
 */
function sideTab(page: IJupyterLabPageFixture, id: string): Locator {
  return page.locator(`.jp-SideBar [data-id="${id}"]`);
}

/**
 * Check that the table of contents icon is on display and dimmed and marked as
 * disabled, or neither of the two.
 */
async function expectIcon(
  page: IJupyterLabPageFixture,
  state: 'enabled' | 'disabled'
): Promise<void> {
  const tab = sideTab(page, TOC);
  await expect(tab).toBeVisible();
  if (state === 'disabled') {
    await expect(tab).toHaveAttribute('aria-disabled', 'true');
  } else {
    await expect(tab).not.toHaveAttribute('aria-disabled');
  }
  await expect(tab.locator('.lm-TabBar-tabIcon')).toHaveCSS(
    'opacity',
    state === 'disabled' ? '0.4' : '1'
  );
  await expect(tab).toHaveCSS('opacity', '1');
}

/**
 * The position and size of every activity bar icon, by panel id.
 */
async function iconPositions(
  page: IJupyterLabPageFixture
): Promise<[string, number, number, number, number][]> {
  return page.evaluate(() =>
    Array.from(document.querySelectorAll('.jp-SideBar .lm-TabBar-tab')).map(
      tab => {
        const { x, y, width, height } = tab.getBoundingClientRect();
        return [(tab as HTMLElement).dataset.id!, x, y, width, height];
      }
    )
  );
}

/**
 * Click the centre of the table of contents icon. `locator.click` waits until
 * an `aria-disabled` element is enabled, so the mouse is used directly.
 */
async function clickIcon(page: IJupyterLabPageFixture): Promise<void> {
  const box = (await sideTab(page, TOC).boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

/**
 * Type a command without a click first and wait for its output, which shows
 * that the active terminal has keyboard focus.
 */
async function expectKeysInTerminal(
  page: IJupyterLabPageFixture,
  value: number
): Promise<void> {
  // The command line holds `$((value+1))`; only the output holds the marker.
  await page.keyboard.type(`echo MKR-$((${value}+1))`);
  await page.keyboard.press('Enter');
  await expect
    .poll(() => terminalText(page), { timeout: 20000 })
    .toContain(`MKR-${value + 1}`);
}

/**
 * The ids of the left sidebar panels, in their order.
 */
async function leftPanels(page: IJupyterLabPageFixture): Promise<string[]> {
  return page.evaluate(() =>
    Array.from((window as any).jupyterapp.shell.widgets('left')).map(
      (widget: any) => widget.id as string
    )
  );
}

/**
 * The ids of the left sidebar panels on display; empty when it is collapsed.
 */
async function shownPanels(page: IJupyterLabPageFixture): Promise<string[]> {
  return page.evaluate(() =>
    Array.from((window as any).jupyterapp.shell.widgets('left'))
      .filter((widget: any) => widget.isVisible)
      .map((widget: any) => widget.id as string)
  );
}

/**
 * The width of the left sidebar panel area.
 */
async function leftWidth(page: IJupyterLabPageFixture): Promise<number> {
  const box = await page.locator('#jp-left-stack').boundingBox();
  return box!.width;
}

/**
 * The text of the active terminal's xterm buffer.
 */
async function terminalText(page: IJupyterLabPageFixture): Promise<string> {
  return page.evaluate(() => {
    const widget = (window as any).jupyterapp.shell.currentWidget;
    const buffer = widget.content._term.buffer.active;
    let text = '';
    for (let i = 0; i < buffer.length; i++) {
      text += buffer.getLine(i)?.translateToString(true) ?? '';
    }
    return text;
  });
}

/**
 * Open the View menu, check whether its Table of Contents entry is disabled,
 * and close the menu with a click on the menu bar.
 */
async function expectViewEntry(
  page: IJupyterLabPageFixture,
  disabled: boolean
): Promise<void> {
  const menu = await page.menu.openLocator('View');
  const entry = await page.menu.getMenuItemLocatorInMenu(
    menu!,
    'Table of Contents'
  );
  await expect(entry!).toBeVisible();
  if (disabled) {
    await expect(entry!).toHaveClass(/lm-mod-disabled/);
  } else {
    await expect(entry!).not.toHaveClass(/lm-mod-disabled/);
  }
  await page.menu.getMenuBarItemLocator('View').click();
  await expect(page.locator('.lm-Menu')).toHaveCount(0);
}

test('ACC-PATCH-82-TOC-DISABLED: the icon is disabled without an eligible file and no icon moves', async ({
  page
}) => {
  await page.goto();
  await waitForApp(page);

  // The launcher is the active tab.
  await expect(page.locator('.jp-Launcher')).toBeVisible();
  await expectIcon(page, 'disabled');
  const positions = await iconPositions(page);
  expect(positions.map(([id]) => id)).toContain(TOC);

  await createNotebook(page);
  await expectIcon(page, 'enabled');
  expect(await iconPositions(page)).toEqual(positions);

  // A web page tab, opened by the server-proxy command.
  await page.route('**/toc-visibility-page.html', route =>
    route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: '<p>Page</p>'
    })
  );
  await page.evaluate(async () => {
    const app = (window as any).jupyterapp;
    await app.commands.execute('server-proxy:open', {
      id: 'toc-visibility-page',
      title: 'Web page',
      url: '/toc-visibility-page.html',
      newBrowserTab: false
    });
  });
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as any).jupyterapp.shell.currentWidget?.title.label as string
      )
    )
    .toBe('Web page');
  await expectIcon(page, 'disabled');
  expect(await iconPositions(page)).toEqual(positions);

  await createTerminal(page);
  await expectIcon(page, 'disabled');
  expect(await iconPositions(page)).toEqual(positions);

  // No tab is open.
  await page.evaluate(() => {
    const shell = (window as any).jupyterapp.shell;
    Array.from(shell.widgets('main')).forEach((widget: any) =>
      widget.dispose()
    );
  });
  await expectIcon(page, 'disabled');
  expect(await iconPositions(page)).toEqual(positions);
});

test('ACC-PATCH-89-TOC-CLICK: a press on the disabled icon changes nothing', async ({
  page
}) => {
  await page.goto();
  await waitForApp(page);
  // The rule a theme uses to override the stock hover background.
  await page.addStyleTag({
    content:
      '.jp-SideBar .lm-TabBar-tab:hover:not(.lm-mod-current) { background: rgb(255, 0, 0); }'
  });
  const first = (await leftPanels(page)).find(id => id !== TOC)!;
  const terminal = await createTerminal(page);
  await expectIcon(page, 'disabled');
  const toc = sideTab(page, TOC);
  const look = () =>
    toc.evaluate(node => {
      const { background, border, cursor } = getComputedStyle(node);
      return { background, border, cursor };
    });
  const stockLook = await look();
  let value = 40;

  for (const open of [[first], []]) {
    if (open.length === 0) {
      await sideTab(page, first).click();
    }
    await activate(page, terminal);
    expect(await shownPanels(page)).toEqual(open);

    await clickIcon(page);
    expect(await toc.evaluate(node => node.matches(':hover'))).toBe(true);
    expect(await look()).toEqual(stockLook);
    expect(stockLook.cursor).toBe('default');
    await expectKeysInTerminal(page, value);
    value += 10;
    expect(await shownPanels(page)).toEqual(open);

    for (const key of ['Enter', 'Space']) {
      await toc.focus();
      await page.keyboard.press(key);
      await expect(toc).toBeFocused();
      expect(await shownPanels(page)).toEqual(open);
    }
    await expect(toc).not.toHaveClass(/lm-mod-current/);
  }

  // The context menu of the icon stays stock.
  await toc.click({ button: 'right', force: true });
  await expect(
    page.locator('.lm-Menu-itemLabel', { hasText: 'Switch Sidebar Side' })
  ).toBeVisible();
  await page.keyboard.press('Escape');

  // The same click and keys work on an eligible tab.
  await createNotebook(page);
  await expectIcon(page, 'enabled');
  await clickIcon(page);
  expect(await shownPanels(page)).toEqual([TOC]);
  await clickIcon(page);
  expect(await shownPanels(page)).toEqual([]);
  await toc.focus();
  await page.keyboard.press('Enter');
  expect(await shownPanels(page)).toEqual([TOC]);
});

test('ACC-PATCH-83-TOC-PANEL: the open panel is replaced at the same width and returns', async ({
  page
}) => {
  await page.goto();
  await waitForApp(page);
  const terminal = await createTerminal(page);
  const notebook = await createNotebook(page);
  await sideTab(page, TOC).click();
  expect(await shownPanels(page)).toEqual([TOC]);
  const width = await leftWidth(page);
  const first = (await leftPanels(page)).find(id => id !== TOC)!;

  await activate(page, terminal);
  expect(await shownPanels(page)).toEqual([first]);
  expect(await leftWidth(page)).toBe(width);

  await expectKeysInTerminal(page, 40);

  await activate(page, notebook);
  expect(await shownPanels(page)).toEqual([TOC]);
  expect(await leftWidth(page)).toBe(width);

  // The user chooses another panel.
  const other = 'jp-running-sessions';
  await activate(page, terminal);
  await sideTab(page, other).click();
  await activate(page, notebook);
  expect(await shownPanels(page)).toEqual([other]);

  // The user collapses the sidebar with a click on the open panel's icon.
  await sideTab(page, TOC).click();
  await activate(page, terminal);
  expect(await shownPanels(page)).toEqual([first]);
  await sideTab(page, first).click();
  expect(await shownPanels(page)).toEqual([]);
  await activate(page, notebook);
  expect(await shownPanels(page)).toEqual([]);
});

test('ACC-PATCH-83-TOC-PANEL: the replaced panel returns after a page reload', async ({
  page
}) => {
  await page.goto();
  await waitForApp(page);
  const first = (await leftPanels(page)).find(id => id !== TOC)!;
  await createNotebook(page);
  // With a running kernel the restored notebook opens no kernel dialog.
  await page.evaluate(async () => {
    await (window as any).jupyterapp.shell.currentWidget.sessionContext.ready;
  });
  await sideTab(page, TOC).click();
  expect(await shownPanels(page)).toEqual([TOC]);

  // Reload once the workspace holds the terminal as the active tab.
  const saved = page.waitForRequest(request => {
    if (
      request.method() !== 'PUT' ||
      !/\/api\/workspaces\//.test(request.url())
    ) {
      return false;
    }
    const layout = request.postDataJSON()?.data?.['layout-restorer:data'];
    return `${layout?.main?.current}`.startsWith('terminal:');
  });
  await createTerminal(page);
  expect(await shownPanels(page)).toEqual([first]);
  await saved;
  await reloadLab(page);

  await expect(page.locator('.jp-Terminal')).toBeVisible();
  await expectIcon(page, 'disabled');
  await expect.poll(() => shownPanels(page)).toEqual([first]);

  await page
    .locator('.lm-DockPanel-tabBar .lm-TabBar-tab', { hasText: '.ipynb' })
    .click();
  await expectIcon(page, 'enabled');
  await expect.poll(() => shownPanels(page)).toEqual([TOC]);
});

test('ACC-PATCH-84-TOC-COMMAND: no command opens the disabled panel', async ({
  page
}) => {
  await page.goto();
  await waitForApp(page);
  const notebook = await createNotebook(page);
  await expectViewEntry(page, false);

  // Collapse the sidebar with the table of contents as its last open panel,
  // which is the panel Ctrl+B expands.
  await sideTab(page, TOC).click();
  expect(await shownPanels(page)).toEqual([TOC]);
  await sideTab(page, TOC).click();
  expect(await shownPanels(page)).toEqual([]);

  const terminal = await createTerminal(page);
  await expectViewEntry(page, true);
  await activate(page, terminal);
  await page.keyboard.press('Control+Shift+K');
  expect(await shownPanels(page)).toEqual([]);

  // A focused terminal sends Ctrl+B and Alt+number to its shell, so these
  // keys are pressed with focus on an activity bar tab.
  const panels = await leftPanels(page);
  const first = panels.find(id => id !== TOC)!;
  await sideTab(page, first).focus();
  await page.keyboard.press('Control+b');
  await expect.poll(() => shownPanels(page)).toEqual([first]);

  // The shortcut does nothing with the sidebar open and collapsed.
  const tocKey = `Alt+${panels.indexOf(TOC) + 1}`;
  await sideTab(page, first).focus();
  await page.keyboard.press(tocKey);
  expect(await shownPanels(page)).toEqual([first]);
  await sideTab(page, first).click();
  await sideTab(page, first).focus();
  await page.keyboard.press(tocKey);
  expect(await shownPanels(page)).toEqual([]);

  // Every other panel keeps the number of its position.
  for (const [index, id] of panels.slice(0, 9).entries()) {
    if (id === TOC || id === first) {
      continue;
    }
    await sideTab(page, first).focus();
    await page.keyboard.press(`Alt+${index + 1}`);
    await expect.poll(() => shownPanels(page)).toEqual([id]);
  }

  // The same keys open the panel on an eligible tab.
  await activate(page, notebook);
  await sideTab(page, first).focus();
  await page.keyboard.press(tocKey);
  await expect.poll(() => shownPanels(page)).toEqual([TOC]);
  await sideTab(page, first).click();
  expect(await shownPanels(page)).toEqual([first]);
  await page.keyboard.press('Control+Shift+K');
  await expect.poll(() => shownPanels(page)).toEqual([TOC]);
});

test('ACC-PATCH-85-TOC-SWITCH: the switch leaves the icon enabled', async ({
  page
}) => {
  await page.goto();
  await waitForApp(page);
  await createTerminal(page);
  await expectIcon(page, 'disabled');

  await setSwitch(page, SWITCH_KEY, false);
  try {
    await createTerminal(page);
    await expectIcon(page, 'enabled');
    await clickIcon(page);
    expect(await shownPanels(page)).toEqual([TOC]);
    await expectViewEntry(page, false);
  } finally {
    await setSwitch(page, SWITCH_KEY, true);
  }

  await createTerminal(page);
  await expectIcon(page, 'disabled');
});

test('ACC-PATCH-88-TOC-SHOW: the icon is enabled for every eligible file, also after a reload', async ({
  page
}) => {
  await page.goto();
  await waitForApp(page);
  await page.contents.uploadContent(
    '# First heading\n\n## Second heading\n',
    'text',
    'toc-visibility.md'
  );
  await page.contents.uploadContent(
    '\\section{Latex heading}\n',
    'text',
    'toc-visibility.tex'
  );
  await page.contents.uploadContent(
    'def python_heading():\n    pass\n',
    'text',
    'toc-visibility.py'
  );
  await page.contents.uploadContent('x = 1\n', 'text', 'toc-visibility-0.py');
  const panels = await leftPanels(page);

  // A new notebook has no headings and keeps the icon enabled.
  await createNotebook(page);
  await expectIcon(page, 'enabled');
  await sideTab(page, TOC).click();

  const headings = page.locator(`#${TOC} .jp-tocItem-content`);
  const files: [string, string, string | null][] = [
    ['toc-visibility.md', 'Markdown Preview', 'Second heading'],
    ['toc-visibility.md', 'Editor', 'Second heading'],
    ['toc-visibility.tex', 'Editor', 'Latex heading'],
    ['toc-visibility-0.py', 'Editor', null],
    ['toc-visibility.py', 'Editor', 'python_heading']
  ];
  for (const [path, factory, heading] of files) {
    await openFile(page, path, factory);
    await expectIcon(page, 'enabled');
    expect(await shownPanels(page)).toEqual([TOC]);
    if (heading) {
      await expect(headings.filter({ hasText: heading })).toHaveCount(1);
    } else {
      await expect(headings).toHaveCount(0);
    }
  }
  expect(await leftPanels(page)).toEqual(panels);

  // Reload once the workspace holds the .py file as the active tab.
  await page.waitForTimeout(2500);
  await reloadLab(page);
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as any).jupyterapp.shell.currentWidget?.title.label as string
      )
    )
    .toBe('toc-visibility.py');
  await expectIcon(page, 'enabled');
  expect(await shownPanels(page)).toEqual([TOC]);
  expect(await leftPanels(page)).toEqual(panels);
  await expect(headings.filter({ hasText: 'python_heading' })).toHaveCount(1);
});
