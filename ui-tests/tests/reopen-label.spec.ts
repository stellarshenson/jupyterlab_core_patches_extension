import { expect, IJupyterLabPageFixture, test } from '@jupyterlab/galata';

import type { Locator } from '@playwright/test';

/**
 * The switch key in the shared settings schema.
 */
const SWITCH_KEY = 'jupyterlab_reopen_label_fix';

/**
 * The folder chain of the closed file, three folders deep.
 */
const NESTED_DIR = 'private/test/reopen-label';

/**
 * The file name of the closed file, longer than the 48-character cap.
 */
const LONG_NAME =
  'this-is-a-very-long-file-name-that-stretches-the-tab-context-menu.txt';

/**
 * The nested path of the closed file.
 */
const NESTED_PATH = `${NESTED_DIR}/${LONG_NAME}`;

/**
 * The shortened file name the Reopen entry shows: 24 characters, an ellipsis
 * and the last 23 characters, 48 in total.
 */
const SHORT_NAME = `${LONG_NAME.slice(0, 24)}…${LONG_NAME.slice(-23)}`;

/**
 * A second file left open, so a tab exists to right-click after the nested
 * file is closed.
 */
const KEEP_OPEN_PATH = 'reopen-label-keep-open.txt';

/**
 * The patched label of the Reopen command.
 */
const PATCHED_REOPEN_LABEL = `Reopen ${SHORT_NAME}`;

/**
 * The stock label of the Reopen command, with the full nested path.
 */
const STOCK_REOPEN_LABEL = `Reopen ${NESTED_PATH}`;

/**
 * The viewport is 1024 px wide; the patched label is at most 55 characters,
 * so a menu wider than this bound is stretched.
 */
const MAX_MENU_WIDTH = 600;

test.use({ autoGoto: false });

/**
 * Wait until the application activated its plugins and restored the layout.
 * The patch reads the switch during activation, so a check made before that
 * point could see the stock label.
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
 * The main-area tab that carries the given file path's file name.
 */
function tabLocator(page: IJupyterLabPageFixture, filePath: string): Locator {
  const name = filePath.slice(filePath.lastIndexOf('/') + 1);
  return page.locator('#jp-main-dock-panel .lm-TabBar-tab', {
    hasText: name
  });
}

/**
 * Upload the nested long-name file and the keep-open file, open both, then
 * close the nested file's tab so its path becomes the last closed document.
 */
async function closeNestedFile(page: IJupyterLabPageFixture): Promise<void> {
  await page.contents.uploadContent('closed document\n', 'text', NESTED_PATH);
  await page.contents.uploadContent('keep open\n', 'text', KEEP_OPEN_PATH);
  await page.evaluate(
    async ({
      nestedPath,
      keepOpenPath
    }: {
      nestedPath: string;
      keepOpenPath: string;
    }) => {
      const app = (window as any).jupyterapp;
      await app.commands.execute('docmanager:open', {
        path: keepOpenPath,
        factory: 'Editor'
      });
      await app.commands.execute('docmanager:open', {
        path: nestedPath,
        factory: 'Editor'
      });
    },
    { nestedPath: NESTED_PATH, keepOpenPath: KEEP_OPEN_PATH }
  );

  const tab = tabLocator(page, NESTED_PATH);
  await expect(tab).toHaveCount(1);
  await tab.click();
  await page
    .locator(
      '#jp-main-dock-panel .lm-TabBar-tab.lm-mod-current .lm-TabBar-tabCloseIcon'
    )
    .click();
  await expect(tab).toHaveCount(0);
}

/**
 * Read the label the command registry gives the Reopen command.
 */
async function reopenLabel(page: IJupyterLabPageFixture): Promise<string> {
  return page.evaluate(() => {
    const app = (window as any).jupyterapp;
    return app.commands.label('recentmenu:reopen-last') as string;
  });
}

/**
 * Right-click the keep-open tab and return the open context menu and its
 * Reopen item label.
 */
async function openTabMenu(
  page: IJupyterLabPageFixture
): Promise<{ menu: Locator; reopenText: string }> {
  const tab = tabLocator(page, KEEP_OPEN_PATH);
  await expect(tab).toHaveCount(1);
  await tab.click({ button: 'right' });
  const menu = page.locator('.lm-Menu');
  await expect(menu).toHaveCount(1);
  await expect(menu).toBeVisible();
  const labels = await menu.locator('.lm-Menu-itemLabel').allTextContents();
  const reopenText = labels.find(text => text.startsWith('Reopen'));
  if (!reopenText) {
    throw new Error('The tab context menu has no Reopen item');
  }
  return { menu, reopenText };
}

test('ACC-PATCH-78-REOPEN-LABEL: the Reopen entry shows the shortened file name and the menu stays narrow', async ({
  page
}) => {
  await page.goto();
  await waitForApp(page);
  await closeNestedFile(page);
  await expect.poll(() => reopenLabel(page)).toBe(PATCHED_REOPEN_LABEL);

  const { menu, reopenText } = await openTabMenu(page);
  const shownName = reopenText.slice('Reopen '.length);
  expect(reopenText.startsWith('Reopen ')).toBe(true);
  expect(reopenText).toBe(PATCHED_REOPEN_LABEL);
  expect(shownName).toBe(SHORT_NAME);
  expect(shownName.length).toBeLessThanOrEqual(48);
  expect(reopenText.length).toBeLessThanOrEqual('Reopen '.length + 48);
  expect(reopenText).not.toContain('/');
  for (const segment of NESTED_DIR.split('/')) {
    expect(shownName).not.toContain(segment);
  }

  const box = await menu.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.width).toBeLessThan(MAX_MENU_WIDTH);

  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
});

test('ACC-PATCH-79-REOPEN-SWITCH: the switch leaves the full Reopen path stock', async ({
  page
}) => {
  await page.goto();
  await waitForApp(page);
  await setSwitch(page, SWITCH_KEY, false);
  try {
    await closeNestedFile(page);
    await expect.poll(() => reopenLabel(page)).toBe(STOCK_REOPEN_LABEL);

    const { menu, reopenText } = await openTabMenu(page);
    expect(reopenText).toBe(STOCK_REOPEN_LABEL);
    expect(reopenText).toContain(NESTED_DIR);
    expect(reopenText).toContain('/');

    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
  } finally {
    await setSwitch(page, SWITCH_KEY, true);
  }
});
