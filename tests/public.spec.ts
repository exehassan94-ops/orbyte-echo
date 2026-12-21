import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { plans } from '../apps/web/app/plans.ts';
for (const width of [320, 375, 768, 1024, 1366, 1440, 1920, 2560]) {
  test('campaign ' + width, async ({ page }, info) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    await page.setViewportSize({
      width,
      height: width < 768 ? 830 : Math.max(800, Math.round(width * 0.61)),
    });
    await page.emulateMedia({ reducedMotion: width === 375 ? 'reduce' : 'no-preference' });
    await page.addInitScript(() => {
      window.shifts = [];
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as (PerformanceEntry & {
          value: number;
          hadRecentInput: boolean;
        })[])
          if (!entry.hadRecentInput) window.shifts.push(entry.value);
      }).observe({ type: 'layout-shift', buffered: true });
    });
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Find. Call. Close.' })).toBeVisible();
    await expect(page.locator('.hero .voice-core svg').first()).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(1350);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await page.screenshot({ path: info.outputPath('public-' + width + '.png') });
    expect(await page.evaluate(() => window.shifts.reduce((a, b) => a + b, 0))).toBeLessThan(0.1);
    if (width === 375 || width === 1440) {
      const violations = (await new AxeBuilder({ page }).analyze()).violations.filter((v) =>
        ['serious', 'critical'].includes(v.impact ?? ''),
      );
      expect(violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([]);
      await page.keyboard.press('Tab');
      await expect(page.getByText('Skip to content')).toBeFocused();
      if (width === 375) {
        await expect(page.locator('.pin-spacer')).toHaveCount(0);
        await page.getByRole('button', { name: 'Menu' }).click();
        await page.keyboard.press('Escape');
        await expect(page.getByRole('button', { name: 'Menu' })).toBeFocused();
      } else {
        await expect(page.locator('.pin-spacer')).toHaveCount(1);
      }
      const chapter = page.getByRole('button', { name: '03 Show Call' });
      await chapter.focus();
      await page.keyboard.press('Enter');
      await expect(page.getByRole('heading', { name: 'Call', exact: true })).toBeInViewport();
      await page.screenshot({ path: info.outputPath('public-story-' + width + '.png') });
      await page.getByLabel('Pause motion').click();
      await expect(page.locator('.pin-spacer')).toHaveCount(0);
      await page.getByRole('button', { name: 'Analytics', exact: true }).click();
      await expect(page.getByText('No sale recorded')).toBeVisible();
      await page.getByText('Real estate', { exact: true }).click();
      await expect(page.getByText(/apartment tour/)).toBeVisible();
    }
    expect(errors).toEqual([]);
  });
}
test('public routes, pricing, simulated playback and FAQ', async ({ page }, info) => {
  test.setTimeout(90000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const path of [
    'pricing',
    'support',
    'privacy',
    'terms',
    'refund',
    'documentation',
    'login',
    'start',
    'demo',
  ]) {
    const response = await page.goto('/' + path);
    expect(response?.ok()).toBe(true);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page).toHaveTitle(/Orbyte Echo/);
    if (path === 'pricing') {
      for (const plan of plans) {
        await expect(page.locator('main')).toContainText(plan.name);
        await expect(page.locator('main')).toContainText('₹' + plan.price);
      }
      await expect(page.locator('main')).not.toContainText(/Lifetime/i);
      await page.locator('summary').first().click();
      await expect(page.locator('details[open]')).toHaveCount(1);
    }
    if (path === 'pricing' || path === 'demo') {
      await page.screenshot({ path: info.outputPath('public-' + path + '.png') });
      const v = (await new AxeBuilder({ page }).analyze()).violations.filter((v) =>
        ['serious', 'critical'].includes(v.impact ?? ''),
      );
      expect(v.map((i) => [i.id, i.nodes.map((n) => n.target)])).toEqual([]);
    }
  }
  for (const lang of ['Hindi', 'Hinglish', 'English']) {
    await page.getByRole('button', { name: lang, exact: true }).click();
    await page.getByRole('button', { name: 'Play demo', exact: true }).click();
    await page.getByRole('button', { name: 'Pause demo' }).click();
    await expect(page.getByRole('button', { name: 'Resume demo' })).toBeVisible();
  }
});

test('documentation deep link preserves reading margins', async ({ page }) => {
  await page.goto('/documentation');
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 375, 768, 1440]) {
    await page.setViewportSize({ width, height: 920 });
    const metrics = await page
      .locator('main h2 + p')
      .first()
      .evaluate((p) => {
        const rect = p.getBoundingClientRect();
        const style = getComputedStyle(p);
        return {
          margin: Math.min(rect.left, innerWidth - rect.right),
          width: rect.width,
          spacing: parseFloat(style.lineHeight) / parseFloat(style.fontSize),
          scroll: document.documentElement.scrollWidth,
        };
      });
    expect(metrics.margin).toBeGreaterThanOrEqual(20);
    expect(metrics.width).toBeLessThanOrEqual(760);
    expect(metrics.spacing).toBeGreaterThanOrEqual(1.55);
    expect(metrics.scroll).toBe(width);
  }
});
