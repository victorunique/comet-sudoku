import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { RuntimePack } from '../../src/domain/types.js';
import { CATALOG } from '../../src/generated/catalog.js';

function loadEasy1(): { givens: string; solution: string } {
  const pack = CATALOG.packs[0];
  if (!pack) throw new Error('Missing pack');
  const data = JSON.parse(readFileSync(resolve('public', pack.url.replace(/^\//, '')), 'utf8')) as RuntimePack;
  const lv = data.levels[0];
  if (!lv) throw new Error('Missing level');
  return { givens: lv.givens, solution: lv.solution };
}

test.describe('Resilience, Offline, Multi-Tab & Privacy (T06, T08, T10, GA-09)', () => {
  test('T08: recovers cleanly from pack 404/HTML error without breaking other packs', async ({ page }) => {
    let failFirst = true;
    await page.route('**/packs/easy-01*.json', async (route) => {
      if (failFirst) {
        failFirst = false;
        await route.fulfill({ status: 404, contentType: 'text/html', body: '<html>Not Found</html>' });
      } else {
        await route.continue();
      }
    });

    await page.goto('/#/play/cs-000001');
    await expect(page.getByText("Couldn't load this level. Try again.")).toBeVisible();
    await page.getByRole('button', { name: 'Try Again' }).click();
    await expect(page.getByRole('grid', { name: 'Sudoku board' })).toBeVisible();
  });

  test('T10 & GA-09: zero third-party requests and full offline play after level is ready', async ({ page, context }) => {
    const externalRequests: string[] = [];
    page.on('request', (req) => {
      const url = req.url();
      if (!url.startsWith('http://127.0.0.1:') && !url.startsWith('data:')) {
        externalRequests.push(url);
      }
    });

    await page.goto('/#/play/cs-000001');
    await page.getByRole('button', { name: 'Skip' }).click();
    await expect(page.getByRole('grid', { name: 'Sudoku board' })).toBeVisible();

    // Go completely offline
    await context.setOffline(true);

    const { givens, solution } = loadEasy1();
    const emptyIdx = givens.indexOf('0');
    await page.locator(`[data-cell="${emptyIdx}"]`).click();
    await page.getByRole('button', { name: `Number ${solution[emptyIdx]}` }).click();
    await expect(page.locator(`[data-cell="${emptyIdx}"]`)).toHaveText(solution[emptyIdx] ?? '');

    // Request hint offline
    await page.getByRole('button', { name: 'Hint' }).click();
    await expect(page.getByRole('button', { name: 'Explain' })).toBeVisible();
    await context.setOffline(false);

    expect(externalRequests).toEqual([]);
  });

  test('T06: two tabs editing the same level detect stale rev conflict', async ({ context }) => {
    const pageA = await context.newPage();
    const pageB = await context.newPage();

    await pageA.goto('/#/play/cs-000001');
    await pageA.getByRole('button', { name: 'Skip' }).click();
    await pageB.goto('/#/play/cs-000001');
    await expect(pageB.getByRole('grid')).toBeVisible();

    const { givens } = loadEasy1();
    const empty1 = givens.indexOf('0');
    const empty2 = givens.indexOf('0', empty1 + 1);

    // Tab A commits rev 0 -> 1
    await pageA.locator(`[data-cell="${empty1}"]`).click();
    await pageA.getByRole('button', { name: 'Number 1' }).click();
    await pageA.waitForTimeout(150);

    // Tab B still holds rev 0 -> must show conflict dialog
    await pageB.locator(`[data-cell="${empty2}"]`).click();
    await pageB.getByRole('button', { name: 'Number 2' }).click();
    await expect(pageB.getByRole('dialog')).toContainText('This level changed in another tab.');
    await pageB.getByRole('dialog').getByRole('button', { name: 'Load Saved Game' }).click();
    await expect(pageB.locator(`[data-cell="${empty1}"]`)).toHaveText('1');
  });
});
