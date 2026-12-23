import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

declare global {
  interface Window {
    shifts: number[];
  }
}

for (const width of [320, 375, 768, 1024, 1366, 1440, 1920, 2560]) {
  test('responsive shell ' + width, async ({ page }, info) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    await page.setViewportSize({ width, height: Math.max(800, Math.round(width * 0.625)) });
    await page.emulateMedia({ reducedMotion: width === 375 ? 'reduce' : 'no-preference' });
    await page.addInitScript(() => {
      const shifts: number[] = [];
      window.shifts = shifts;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if ('value' in entry && typeof entry.value === 'number') {
            shifts.push(entry.value);
          }
        }
      }).observe({ type: 'layout-shift', buffered: true });
    });
    await page.goto('/status');
    await expect(page).toHaveTitle(/Orbyte Echo/);
    await expect(page.getByRole('heading', { name: 'Find. Call. Close.' })).toBeVisible();
    await expect(page.getByText('Operational', { exact: true })).toBeVisible();
    await expect(page.getByText('Live', { exact: true })).toBeVisible();
    await expect(page.getByText('Ready', { exact: true })).toBeVisible();
    await expect(
      page.getByRole('contentinfo').getByText('A product of ORBYTE Developer Infrastructure.'),
    ).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    expect(
      await page.evaluate(() =>
        ['charcoal', 'white', 'lime'].map((name) =>
          getComputedStyle(document.documentElement)
            .getPropertyValue('--color-' + name)
            .trim()
            .toUpperCase(),
        ),
      ),
    ).toEqual(['#101211', '#FFFFFF', '#B6F500']);
    if (width === 375) expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
    // Full-page capture temporarily resizes Chromium. Measure the real viewport first.
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    expect(await page.evaluate(() => window.shifts.reduce((sum, x) => sum + x, 0))).toBeLessThan(
      0.1,
    );
    await page.screenshot({ path: info.outputPath('shell.png'), fullPage: true });
    await page.keyboard.press('Tab');
    const button = page.getByRole('button', { name: 'Check again' });
    await expect(button).toBeFocused();
    const response = page.waitForResponse('**/health/ready');
    await page.keyboard.press('Enter');
    expect((await response).status()).toBe(200);
    await expect(button).toBeEnabled();
    if (width === 375 || width === 1440) {
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.filter((v) => ['serious', 'critical'].includes(v.impact ?? ''))).toEqual(
        [],
      );
    }
    expect(errors).toEqual([]);
  });
}
test('readiness failure, offline and recovery', async ({ page }) => {
  await page.route('**/health/ready', (route) =>
    route.fulfill({ status: 503, json: { status: 'unavailable' } }),
  );
  await page.goto('/status');
  await expect(page.getByText('Not ready', { exact: true })).toBeVisible();
  await expect(page.getByText('Live', { exact: true })).toBeVisible();
  await page.route('**/health/live', (route) => route.abort());
  await page.getByRole('button').click();
  await expect(page.getByText('Offline', { exact: true })).toBeVisible();
  await page.unrouteAll();
  await page.getByRole('button').click();
  await expect(page.getByText('Operational', { exact: true })).toBeVisible();
});
