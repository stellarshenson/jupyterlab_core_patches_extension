import { expect, IJupyterLabPageFixture, test } from '@jupyterlab/galata';

import type { Locator } from '@playwright/test';

/**
 * The switch key in the shared settings schema.
 */
const SWITCH_KEY = 'jupyterlab_iframe_menu_fix';

/**
 * The same-origin path of the page served by a route fixture rather than the
 * contents API, so the page iframe is same-origin and needs no backend.
 */
const PAGE_PREFIX = '/iframe-menu-pages';

/**
 * The file name of the routed page.
 */
const PAGE_FILE = 'page.html';

/**
 * The tab id. `server-proxy:open` gives it to the tab's IFrame widget.
 */
const TAB_ID = 'iframe-menu-tab';

/**
 * The tab title.
 */
const TAB_TITLE = 'Iframe menu page';

/**
 * The page under test. It has a focusable button for the Escape case and
 * counts every pointerdown on its window, so a press is readable from the lab.
 */
const PAGE_HTML = `<!doctype html>
<html>
  <head>
    <title>Iframe menu page</title>
  </head>
  <body>
    <button id="focus-target">Focus target</button>
    <script>
      window.__presses = 0;
      window.addEventListener('pointerdown', () => {
        window.__presses += 1;
      });
    </script>
  </body>
</html>
`;

test.use({ autoGoto: false });

/**
 * Wait until the application activated its plugins and restored the layout.
 * The patch installs its document load listener during activation.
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
 * Serve the test page from a same-origin route and return its URL.
 */
async function mockPage(page: IJupyterLabPageFixture): Promise<string> {
  await page.route(`**${PAGE_PREFIX}/*.html*`, route =>
    route.fulfill({ status: 200, contentType: 'text/html', body: PAGE_HTML })
  );
  return `${PAGE_PREFIX}/${PAGE_FILE}`;
}

/**
 * Open the page tab through the `server-proxy:open` command.
 */
async function openPageTab(
  page: IJupyterLabPageFixture,
  url: string
): Promise<void> {
  await page.evaluate(
    async args => {
      const app = (window as any).jupyterapp;
      await app.commands.execute('server-proxy:open', args);
    },
    { id: TAB_ID, title: TAB_TITLE, url, newBrowserTab: false }
  );
}

/**
 * Wait until the page iframe document is complete, so its load event has
 * reached the patch's document capture listener.
 */
async function waitForFrameReady(page: IJupyterLabPageFixture): Promise<void> {
  await expect
    .poll(() =>
      page.evaluate((id: string) => {
        const iframe = document.getElementById(id)?.querySelector('iframe');
        if (!iframe) {
          return null;
        }
        try {
          return iframe.contentDocument?.readyState ?? null;
        } catch {
          return null;
        }
      }, TAB_ID)
    )
    .toBe('complete');
  await page.waitForTimeout(100);
}

/**
 * The main-area tab that holds the test page.
 */
function tabLocator(page: IJupyterLabPageFixture): Locator {
  return page.locator('#jp-main-dock-panel .lm-TabBar-tab', {
    hasText: TAB_TITLE
  });
}

/**
 * Assert that a lab context menu is open. An open Lumino menu is attached to
 * the document and visible; a closed menu is detached.
 */
async function expectMenuOpen(page: IJupyterLabPageFixture): Promise<void> {
  const menu = page.locator('.lm-Menu');
  await expect(menu).toHaveCount(1);
  await expect(menu).toBeVisible();
}

/**
 * Assert that no lab context menu is open: a closed Lumino menu is detached.
 */
async function expectMenuClosed(page: IJupyterLabPageFixture): Promise<void> {
  await expect(page.locator('.lm-Menu')).toHaveCount(0);
}

/**
 * A point inside the page iframe, away from the tab context menu anchored at
 * the tab bar, in lab viewport coordinates.
 */
async function framePressPoint(
  page: IJupyterLabPageFixture
): Promise<{ x: number; y: number }> {
  return page.evaluate((id: string) => {
    const iframe = document.getElementById(id)?.querySelector('iframe');
    if (!iframe) {
      throw new Error('The page iframe is absent');
    }
    const rect = iframe.getBoundingClientRect();
    return {
      x: rect.left + rect.width * 0.8,
      y: rect.top + rect.height * 0.8
    };
  }, TAB_ID);
}

/**
 * Read the page's pointerdown counter, or -1 while the document is not
 * readable.
 */
async function pressCount(page: IJupyterLabPageFixture): Promise<number> {
  return page.evaluate((id: string) => {
    const iframe = document.getElementById(id)?.querySelector('iframe');
    try {
      return (iframe?.contentWindow as any)?.__presses ?? -1;
    } catch {
      return -1;
    }
  }, TAB_ID);
}

/**
 * Read the tag name of the focused element inside the page iframe.
 */
async function frameActiveElement(
  page: IJupyterLabPageFixture
): Promise<string | null> {
  return page.evaluate((id: string) => {
    const iframe = document.getElementById(id)?.querySelector('iframe');
    try {
      return iframe?.contentDocument?.activeElement?.tagName ?? null;
    } catch {
      return null;
    }
  }, TAB_ID);
}

test('ACC-PATCH-73-PAGE-PRESS: a press inside the page closes the tab menu', async ({
  page
}) => {
  const url = await mockPage(page);
  await page.goto();
  await waitForApp(page);
  await openPageTab(page, url);
  await waitForFrameReady(page);

  const tab = tabLocator(page);
  await tab.click({ button: 'right' });
  await expectMenuOpen(page);

  const point = await framePressPoint(page);
  await page.mouse.click(point.x, point.y, { button: 'left' });
  await expectMenuClosed(page);
  await expect.poll(() => pressCount(page)).toBe(1);

  await tab.click({ button: 'right' });
  await expectMenuOpen(page);
  await page.mouse.click(point.x, point.y, { button: 'right' });
  await expectMenuClosed(page);
  await expect.poll(() => pressCount(page)).toBe(2);
});

test('ACC-PATCH-74-PAGE-ESCAPE: Escape inside the page closes the tab menu', async ({
  page
}) => {
  const url = await mockPage(page);
  await page.goto();
  await waitForApp(page);
  await openPageTab(page, url);
  await waitForFrameReady(page);

  const tab = tabLocator(page);
  await tab.click({ button: 'right' });
  await expectMenuOpen(page);

  await page.frameLocator(`#${TAB_ID} iframe`).locator('#focus-target').focus();
  await expect.poll(() => frameActiveElement(page)).toBe('BUTTON');
  await expectMenuOpen(page);

  await page.keyboard.press('Escape');
  await expectMenuClosed(page);
});

test('ACC-PATCH-75-PAGE-SWITCH: the switch turns the iframe menu patch off and on', async ({
  page
}) => {
  const url = await mockPage(page);
  await page.goto();
  await waitForApp(page);
  await setSwitch(page, SWITCH_KEY, false);

  await openPageTab(page, url);
  await waitForFrameReady(page);
  const tab = tabLocator(page);
  await tab.click({ button: 'right' });
  await expectMenuOpen(page);

  const point = await framePressPoint(page);
  await page.mouse.click(point.x, point.y, { button: 'left' });
  await expect.poll(() => pressCount(page)).toBe(1);
  await expectMenuOpen(page);

  await setSwitch(page, SWITCH_KEY, true);
});
