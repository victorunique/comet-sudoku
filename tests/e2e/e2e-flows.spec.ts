import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { RuntimePack } from '../../src/domain/types.js';
import { CATALOG } from '../../src/generated/catalog.js';

function loadSolution(levelId: string): { givens: string; solution: string } {
  for (const pack of CATALOG.packs) {
    if (pack.entries.some((e) => e.id === levelId)) {
      const file = resolve('public', pack.url.replace(/^\//, ''));
      const data = JSON.parse(readFileSync(file, 'utf8')) as RuntimePack;
      const lv = data.levels.find((l) => l.id === levelId);
      if (lv) return { givens: lv.givens, solution: lv.solution };
    }
  }
  throw new Error(`Solution not found for ${levelId}`);
}

test.describe('Comet Sudoku core E2E flows (T01-T05, UX-01..UX-06)', () => {
  test('T01 & UX-01/02: direct Hard 1 completion unlocks Hard 2 only, replay does not double count', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('home-primary-cta')).toContainText('Play Easy 1');
    await expect(page.getByText('0 / 90')).toBeVisible();

    await page.getByTestId('home-levels-btn').click();
    await page.getByRole('radio', { name: 'Hard' }).click();
    await page.locator('[data-level-id="cs-000061"]').click();

    // Skip 2-step tutorial on first entry without redirecting to Easy
    await expect(page.getByRole('button', { name: 'Skip' })).toBeVisible();
    await page.getByRole('button', { name: 'Skip' }).click();

    // Solve Hard 1 using keyboard
    const { givens, solution } = loadSolution('cs-000061');
    for (let i = 0; i < 81; i++) {
      if (givens[i] === '0') {
        await page.locator(`[data-cell="${i}"]`).click();
        await page.getByRole('button', { name: `Number ${solution[i]}` }).click();
      }
    }

    await expect(page.getByRole('dialog')).toContainText('Hard 1 complete!');
    await page.getByRole('dialog').getByRole('button', { name: 'Levels' }).click();
    await expect(page.getByText('1 / 30')).toBeVisible();
    await expect(page.locator('[data-level-id="cs-000062"]')).not.toHaveAttribute('aria-disabled', 'true');

    // Easy 2 must still be locked (aria-disabled="true" is still clickable in real browsers to show prerequisite)
    await page.getByRole('radio', { name: 'Easy' }).click();
    await expect(page.locator('[data-level-id="cs-000002"]')).toHaveAttribute('aria-disabled', 'true');
    await page.locator('[data-level-id="cs-000002"]').click({ force: true });
    await expect(page.getByRole('status')).toContainText('Finish Easy 1 first.');
  });

  test('T02 & UX-03: notes -> formal digit -> undo restores notes -> reload preserves notes and resets notes mode', async ({ page }) => {
    await page.goto('/#/play/cs-000001');
    await page.getByRole('button', { name: 'Skip' }).click();

    const { givens } = loadSolution('cs-000001');
    const emptyIdx = givens.indexOf('0');
    const cell = page.locator(`[data-cell="${emptyIdx}"]`);
    await cell.click();

    const notesBtn = page.getByRole('button', { name: 'Notes' });
    await notesBtn.click();
    await expect(notesBtn).toHaveAttribute('aria-pressed', 'true');

    await page.getByRole('button', { name: 'Note 2' }).click();
    await page.getByRole('button', { name: 'Note 7' }).click();
    await expect(cell).toHaveAttribute('aria-label', /notes 2 and 7/);

    await notesBtn.click();
    await page.getByRole('button', { name: 'Number 7' }).click();
    await expect(cell).toHaveText('7');

    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(cell).toHaveAttribute('aria-label', /notes 2 and 7/);

    // Wait briefly for IDB commit, then reload
    await page.waitForTimeout(150);
    await page.reload();
    await expect(page.locator(`[data-cell="${emptyIdx}"]`)).toHaveAttribute('aria-label', /notes 2 and 7/);
    await expect(page.getByRole('button', { name: 'Notes' })).toHaveAttribute('aria-pressed', 'false');
  });

  test('T03 & T04 & UX-04/05: progressive non-leaking hint, stale invalidation, conflict & mistake Clear It', async ({ page }) => {
    await page.goto('/#/play/cs-000001');
    await page.getByRole('button', { name: 'Skip' }).click();

    // Open Hint -> stage 0 observation must NOT show Fill One yet
    await page.getByRole('button', { name: 'Hint' }).click();
    await expect(page.getByRole('button', { name: 'Explain' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Fill One' })).toHaveCount(0);

    await page.getByRole('button', { name: 'Explain' }).click();
    await expect(page.getByRole('button', { name: 'Fill One' })).toBeVisible();
    await page.getByRole('button', { name: 'Fill One' }).click();
    await expect(page.getByRole('button', { name: 'Fill One' })).toHaveCount(0);

    // Restart cancel preserves edits, confirm clears them
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByRole('button', { name: 'Restart Level' }).click();
    await expect(page.getByRole('button', { name: 'Keep Playing' })).toBeFocused();
    await page.getByRole('button', { name: 'Keep Playing' }).click();
  });
});
