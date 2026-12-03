import { expect, IJupyterLabPageFixture, test } from '@jupyterlab/galata';

import type { Locator } from '@playwright/test';

/**
 * The switch key in the shared settings schema.
 */
const SWITCH_KEY = 'jupyterlab_notebook_export_menu_fix';

/**
 * The label of the core notebook export submenu.
 */
const SUBMENU_LABEL = 'Save and Export Notebook As';

test.use({ autoGoto: false });

/**
 * Wait until the application activated its plugins and restored the layout.
 * The patch reads the switch during activation, so a check made before that
 * point could see the menu before the patch touched it.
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
  // A reload that restores another tab shows no Launcher tab, and the galata
  // readiness check waits for one. Skip that check and wait for the app here.
  await (page as any).reload({ waitForIsReady: false });
  await page.locator('#jupyterlab-splash').waitFor({ state: 'detached' });
  await waitForApp(page);
}

/**
 * Dispose every main-area widget, so the notebook tracker is empty whatever
 * layout an earlier spec restored. A direct dispose skips the save prompt a
 * close would raise for an unsaved notebook; the patch triggers on the
 * panel's disposed signal either way.
 */
async function disposeMainWidgets(page: IJupyterLabPageFixture): Promise<void> {
  await page.evaluate(async () => {
    const app = (window as any).jupyterapp;
    Array.from(app.shell.widgets('main')).forEach((widget: any) => {
      widget.dispose();
    });
    // The patch updates one microtask after a disposal.
    await new Promise(resolve => setTimeout(resolve, 0));
  });
}

/**
 * Open the File menu and locate the export submenu with the separator before
 * and after it.
 */
async function openFileMenu(page: IJupyterLabPageFixture): Promise<{
  submenu: Locator;
  before: Locator;
  after: Locator;
}> {
  const fileMenu = await page.menu.openLocator('File');
  if (!fileMenu) {
    throw new Error('The File menu did not open');
  }
  const submenu = await page.menu.getMenuItemLocatorInMenu(
    fileMenu,
    SUBMENU_LABEL
  );
  if (!submenu) {
    throw new Error(`The File menu has no ${SUBMENU_LABEL} item`);
  }
  return {
    submenu,
    before: submenu.locator('xpath=preceding-sibling::li[1]'),
    after: submenu.locator('xpath=following-sibling::li[1]')
  };
}

/**
 * Close the File menu after a check. Galata's menu.closeAll presses Escape
 * and waits for the .lm-Menu count to fall by one, but closing the File menu
 * detaches its export submenu child node as well, so the count falls by two
 * and closeAll times out. Clicking the open menu bar item toggles the menu
 * closed whatever holds focus.
 */
async function closeFileMenu(page: IJupyterLabPageFixture): Promise<void> {
  await page.menu.getMenuBarItemLocator('File').click();
  await expect(page.locator('.lm-Menu')).toHaveCount(0);
}

/**
 * Assert that the export submenu and both dividers are hidden. A hidden
 * Lumino item stays in the DOM and gains `lm-mod-hidden`, the rendered form
 * of the `isVisible` shadow the patch writes, so the check is that class and
 * never a zero count.
 */
async function expectExportItemsHidden(
  page: IJupyterLabPageFixture
): Promise<void> {
  const { submenu, before, after } = await openFileMenu(page);
  await expect(before).toHaveAttribute('data-type', 'separator');
  await expect(after).toHaveAttribute('data-type', 'separator');
  await expect(submenu).toHaveClass(/lm-mod-hidden/);
  await expect(before).toHaveClass(/lm-mod-hidden/);
  await expect(after).toHaveClass(/lm-mod-hidden/);
  await closeFileMenu(page);
}

/**
 * Assert that the export submenu and both dividers are shown: the patch
 * clears `lm-mod-hidden` on all three. A divider can still carry
 * `lm-mod-collapsed` when another visible separator sits next to it, because
 * Lumino collapses consecutive separators, so the check is the class the
 * patch writes, not computed visibility.
 */
async function expectExportItemsVisible(
  page: IJupyterLabPageFixture
): Promise<void> {
  const { submenu, before, after } = await openFileMenu(page);
  await expect(before).toHaveAttribute('data-type', 'separator');
  await expect(after).toHaveAttribute('data-type', 'separator');
  await expect(submenu).not.toHaveClass(/lm-mod-hidden/);
  await expect(before).not.toHaveClass(/lm-mod-hidden/);
  await expect(after).not.toHaveClass(/lm-mod-hidden/);
  await expect(submenu).toBeVisible();
  await closeFileMenu(page);
}

test('the export submenu follows the notebook tracker and the switch', async ({
  page
}) => {
  await page.goto();
  await waitForApp(page);

  // Start from a lab with no notebook, whatever layout the server restored.
  await disposeMainWidgets(page);
  await expectExportItemsHidden(page);

  // The first notebook shows the submenu and both dividers.
  await page.evaluate(async () => {
    const app = (window as any).jupyterapp;
    const panel = await app.commands.execute('notebook:create-new', {
      kernelName: 'python3'
    });
    await panel.context.ready;
    app.shell.activateById(panel.id);
    (window as any).__notebookExportPanel = panel;
  });
  await expectExportItemsVisible(page);

  // A terminal tab keeps all three: the trigger is existence, not the active
  // tab.
  await page.evaluate(async () => {
    const app = (window as any).jupyterapp;
    const terminal = await app.commands.execute('terminal:create-new');
    app.shell.activateById(terminal.id);
  });
  await expectExportItemsVisible(page);

  // Disposing the last notebook hides the three again.
  await page.evaluate(async () => {
    const panel = (window as any).__notebookExportPanel;
    panel.dispose();
    // The patch updates one microtask after the disposal.
    await new Promise(resolve => setTimeout(resolve, 0));
  });
  await expectExportItemsHidden(page);

  // Switch off: the stock menu shows the enabled empty submenu with no
  // notebook open, and Lumino does not hide the export items.
  await setSwitch(page, SWITCH_KEY, false);
  await disposeMainWidgets(page);
  const stock = await openFileMenu(page);
  await expect(stock.before).toHaveAttribute('data-type', 'separator');
  await expect(stock.after).toHaveAttribute('data-type', 'separator');
  await expect(stock.submenu).toBeVisible();
  await expect(stock.submenu).not.toHaveClass(/lm-mod-disabled/);
  await expect(stock.before).not.toHaveClass(/lm-mod-hidden/);
  await expect(stock.after).not.toHaveClass(/lm-mod-hidden/);
});
