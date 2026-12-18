import { expect, test } from '@playwright/test';

const VIEWPORTS = [
  { name: 'compact-mobile', width: 320, height: 568 },
  { name: 'mobile-360', width: 360, height: 640 },
  { name: 'mobile-390', width: 390, height: 844 },
  { name: 'landscape-667', width: 667, height: 375 },
  { name: 'tablet-768', width: 768, height: 1024 },
  { name: 'desktop-1366', width: 1366, height: 768 }
] as const;

test.describe('Responsive viewports, accessibility & visual audit (UX-09..UX-11)', () => {
  for (const vp of VIEWPORTS) {
    test(`viewport ${vp.name} (${vp.width}x${vp.height}): no overflow, cell >= 32px, controls >= 44px`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/#/play/cs-000001');
      await page.getByRole('button', { name: 'Skip' }).click();

      const grid = page.getByRole('grid', { name: 'Sudoku board' });
      await expect(grid).toBeVisible();

      const hasHorizontalOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth
      );
      expect(hasHorizontalOverflow).toBe(false);

      const cellBox = await page.locator('[data-cell="0"]').boundingBox();
      expect(cellBox).not.toBeNull();
      expect(cellBox?.width ?? 0).toBeGreaterThanOrEqual(32);
      expect(cellBox?.height ?? 0).toBeGreaterThanOrEqual(32);

      const hintBox = await page.getByRole('button', { name: 'Hint' }).boundingBox();
      expect(hintBox).not.toBeNull();
      expect(hintBox?.width ?? 0).toBeGreaterThanOrEqual(44);
      expect(hintBox?.height ?? 0).toBeGreaterThanOrEqual(44);
    });
  }

  test('keyboard navigation, theme toggle persistence, and visual audit screenshots', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await expect(page.getByTestId('home-primary-cta')).toBeVisible();
    await page.screenshot({ path: 'test-results/audit-home-mobile.png' });

    await page.getByTestId('home-levels-btn').click();
    await expect(page.getByRole('radiogroup', { name: 'Difficulty' })).toBeVisible();
    await page.screenshot({ path: 'test-results/audit-levels-mobile.png' });

    await page.locator('[data-level-id="cs-000001"]').click();
    await page.getByRole('button', { name: 'Skip' }).click();

    // Keyboard roving tabindex test
    const cell0 = page.locator('[data-cell="0"]');
    await cell0.focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('[data-cell="1"]')).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(page.locator('[data-cell="10"]')).toBeFocused();

    // Switch to Dark theme in Settings and verify persistence
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.screenshot({ path: 'test-results/audit-settings-mobile.png' });
    await page.getByRole('radio', { name: 'Dark' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.keyboard.press('Escape');

    // Desktop dark + Hint screenshot
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.getByRole('button', { name: 'Hint' }).click();
    await page.screenshot({ path: 'test-results/audit-wide-dark-hint.png' });

    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  });

  test('enforces production CSP (style-src self) with zero violations and large bold cell digits', async ({ page }) => {
    const cspErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error' && msg.text().toLowerCase().includes('content security policy')) {
        cspErrors.push(msg.text());
      }
    });

    await page.route('**/*', async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        headers: {
          ...response.headers(),
          'Content-Security-Policy':
            "default-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; font-src 'self'"
        }
      });
    });

    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/#/play/cs-000001');
    await page.getByRole('button', { name: 'Skip' }).click();

    const digitStyle = await page.locator('.cell-digit').first().evaluate((el) => {
      const cs = getComputedStyle(el);
      return { fontSize: parseFloat(cs.fontSize), fontWeight: Number(cs.fontWeight) };
    });
    expect(digitStyle.fontSize).toBeGreaterThanOrEqual(36);
    expect(digitStyle.fontWeight).toBeGreaterThanOrEqual(800);
    expect(cspErrors).toEqual([]);
  });
});
