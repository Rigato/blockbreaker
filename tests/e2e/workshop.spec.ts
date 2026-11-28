import { expect, test, type Page } from '@playwright/test';
import {
  collapseDebugPanel,
  forceVictory,
  monitorPage,
  startPlay,
  waitForMenu,
} from './helpers';

const SECOND_CHANCE = '.workshop__node[data-node-id="second_chance"]';
const CONDUCTOR = '.workshop__node[data-node-id="conductor"]';
const LASER_FOCUS = '.workshop__node[data-node-id="laser_focus"]';
const BOMBARDIER_FUSE = '.workshop__node[data-node-id="bombardier_fuse"]';

async function addSparks(page: Page, amount: number): Promise<void> {
  await page.evaluate((value) => {
    const game = (
      window as unknown as { __bricklike?: { debugAddSparks(amount: number): void } }
    ).__bricklike;
    if (!game) throw new Error('debug game handle is unavailable');
    game.debugAddSparks(value);
  }, amount);
}

async function openWorkshop(page: Page): Promise<void> {
  await collapseDebugPanel(page);
  await page.locator('#workshop-button').click();
  await expect(page.locator('.workshop:not([hidden])')).toBeVisible();
}

async function selectNode(page: Page, selector: string): Promise<void> {
  const node = page.locator(selector);
  await node.scrollIntoViewIfNeeded();
  await node.click();
}

async function expectNoDocumentScroll(page: Page): Promise<void> {
  const metrics = await page.evaluate(() => ({
    innerWidth: window.innerWidth,
    innerHeight: window.innerHeight,
    scrollWidth: document.documentElement.scrollWidth,
    scrollHeight: document.documentElement.scrollHeight,
  }));
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.innerWidth + 1);
  expect(metrics.scrollHeight).toBeLessThanOrEqual(metrics.innerHeight + 1);
}

async function expectInsideViewport(page: Page, selector: string): Promise<void> {
  const box = await page.locator(selector).first().boundingBox();
  expect(box, `${selector} should render`).not.toBeNull();
  const viewport = page.viewportSize();
  if (!box || !viewport) return;
  expect(box.x).toBeGreaterThanOrEqual(-1);
  expect(box.y).toBeGreaterThanOrEqual(-1);
  expect(box.x + box.width).toBeLessThanOrEqual(viewport.width + 1);
  expect(box.y + box.height).toBeLessThanOrEqual(viewport.height + 1);
}

test.describe('workshop', () => {
  test('fresh save: menu strip shows 0 Sparks and locked nodes need more', async ({ page }) => {
    const monitor = monitorPage(page);
    await page.goto('/?debug=1&resetSave=1');
    await waitForMenu(page);

    const strip = page.locator('#workshop-button');
    await expect(strip).toBeVisible();
    await expect(strip).toContainText('Workshop');
    await expect(strip).toContainText('Unlock perks and mods');
    await expect(strip).toContainText('0 Sparks');
    await expect(strip.locator('.menu__workshop-ready')).toBeHidden();
    await expect(strip.locator('.menu__workshop-count')).toContainText('10 / 36');
    await expect(strip.locator('.menu__workshop-left')).toHaveText('26 left');
    await expect(strip).toHaveAttribute(
      'aria-label',
      'Workshop, 10 of 36 nodes unlocked, 0 Sparks',
    );
    const initialProgress = await strip
      .locator('.menu__workshop-progress-fill')
      .evaluate((element) => element.getBoundingClientRect().width);
    expect(initialProgress).toBeGreaterThan(0);

    await openWorkshop(page);
    const workshop = page.locator('.workshop:not([hidden])');
    await expect(page.locator('#workshop-sparks')).toHaveText('0 Sparks');
    await expect(workshop.locator('.workshop__band-title')).toHaveText([
      'Starters',
      'Tier 1',
      'Tier 2',
      'Tier 3',
      'Tier 4',
    ]);
    await expect(workshop.locator('.workshop__node')).toHaveCount(36);

    await selectNode(page, SECOND_CHANCE);
    const detail = page.locator('.workshop__detail');
    await expect(detail).toContainText('Second Chance');
    await expect(detail).toContainText('Need 12 more Sparks');
    await expect(detail.locator('.workshop__buy')).toBeDisabled();
    await expect(page.locator('#workshop-sparks')).toHaveText('0 Sparks');

    // Debug Sparks emit meta:changed, so the open dialog refreshes in place.
    await addSparks(page, 20);
    await expect(page.locator('#workshop-sparks')).toHaveText('20 Sparks');
    await selectNode(page, SECOND_CHANCE);
    await expect(page.locator('.workshop__detail .workshop__buy')).toBeEnabled();

    await page.keyboard.press('Escape');
    await expect(page.locator('.workshop')).toBeHidden();
    await expect(strip).toBeFocused();

    expect(monitor.pageErrors).toEqual([]);
    expect(monitor.consoleErrors).toEqual([]);
  });

  test('buy a perk, then a mod, and keep both across reloads', async ({ page }) => {
    await page.goto('/?debug=1&resetSave=1');
    await waitForMenu(page);

    const strip = page.locator('#workshop-button');
    await addSparks(page, 200);
    await expect(strip).toContainText('200 Sparks');
    await expect(strip.locator('.menu__workshop-ready')).toBeVisible();
    await expect(strip.locator('.menu__workshop-count')).toContainText('10 / 36');
    const progressBefore = await strip
      .locator('.menu__workshop-progress-fill')
      .evaluate((element) => element.getBoundingClientRect().width);

    await openWorkshop(page);
    await selectNode(page, SECOND_CHANCE);
    await expect(page.locator('.workshop__detail .workshop__buy')).toBeEnabled();
    await page.locator('.workshop__detail .workshop__buy').click();
    await expect(page.locator('#workshop-sparks')).toHaveText('188 Sparks');
    await expect(page.locator('#workshop-status')).toHaveText('Second Chance unlocked.');
    await expect(page.locator(SECOND_CHANCE)).toHaveAttribute('data-state', 'owned');

    // The mod becomes buyable only after its parent perk is owned.
    await selectNode(page, BOMBARDIER_FUSE);
    await expect(page.locator('.workshop__detail')).toContainText('Requires Bombardier');
    await expect(page.locator('.workshop__detail .workshop__buy')).toBeDisabled();

    await selectNode(page, LASER_FOCUS);
    await expect(page.locator('.workshop__detail .workshop__buy')).toBeEnabled();
    await page.locator('.workshop__detail .workshop__buy').click();
    await expect(page.locator('#workshop-sparks')).toHaveText('152 Sparks');
    await expect(page.locator('#workshop-status')).toHaveText('Laser Focus unlocked.');
    await expect(page.locator(LASER_FOCUS)).toHaveAttribute('data-state', 'owned');

    await page.locator('#workshop-close').click();
    await expect(page.locator('.workshop')).toBeHidden();
    await expect(strip).toContainText('152 Sparks');
    await expect(strip.locator('.menu__workshop-count')).toContainText('12 / 36');
    await expect(strip.locator('.menu__workshop-left')).toHaveText('24 left');
    const progressAfter = await strip
      .locator('.menu__workshop-progress-fill')
      .evaluate((element) => element.getBoundingClientRect().width);
    expect(progressAfter).toBeGreaterThan(progressBefore);

    // Sparks and both unlocks are already on disk before the reload.
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem('bb.save') ?? ''))
      .toContain('"laser_focus"');

    await page.goto('/?debug=1');
    await waitForMenu(page);
    await expect(strip).toContainText('152 Sparks');
    await expect(strip.locator('.menu__workshop-count')).toContainText('12 / 36');

    await openWorkshop(page);
    await expect(page.locator('#workshop-sparks')).toHaveText('152 Sparks');
    await expect(page.locator(SECOND_CHANCE)).toHaveAttribute('data-state', 'owned');
    await expect(page.locator(LASER_FOCUS)).toHaveAttribute('data-state', 'owned');
  });

  test('results show Sparks earned and the new total', async ({ page }) => {
    await page.goto('/?debug=1&resetSave=1');
    await waitForMenu(page);
    await startPlay(page);
    await forceVictory(page);

    const sparks = page.locator('#results-sparks');
    await expect(sparks).toBeVisible();
    await expect(sparks).toHaveText('+12 Sparks · total 12 · phase clear included');
    await expect(page.locator('#results-sparks-breakdown')).toHaveText(
      'Clear 6 · First clear 6',
    );
  });

  test('HUD shows the run Sparks chip and award toast at 320px', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto('/?debug=1&resetSave=1');
    await waitForMenu(page);
    await startPlay(page);
    // `?debug=1` hides the HUD top bar; restore it for this visual check.
    await page.evaluate(() => {
      delete document.documentElement.dataset.debug;
    });

    const chip = page.locator('.hud__chip--sparks');
    const toast = page.locator('.hud__spark-toast');
    await expect(chip).toBeHidden();

    // QA-only shortcut: award through the live run tracker instead of playing a
    // whole wave, then refresh the snapshot the HUD normally receives.
    await page.evaluate(() => {
      const game = (
        window as unknown as {
          __bricklike?: {
            debugAwardRunSparks(amount: number, reason: string): void;
            getHudState(): { runSparks?: number };
            restartWave(): void;
          };
        }
      ).__bricklike;
      if (!game) throw new Error('debug game handle is unavailable');
      game.debugAwardRunSparks(3, 'combo');
    });

    // Assert the transient toast first so a slow CI runner cannot miss it.
    await expect(toast).toBeVisible();
    await expect(toast).toHaveText('+3 Sparks · Combo');
    await expect(chip).toBeVisible();
    await expect(chip).toHaveText('Sparks 3');
    await expectInsideViewport(page, '.hud__chip--sparks');
    await expect(toast).toBeHidden({ timeout: 4_000 });

    // Retrying the same wave must not pay its Sparks again in this run.
    const before = await page.evaluate(() => {
      const game = (
        window as unknown as {
          __bricklike?: { getHudState(): { runSparks?: number } };
        }
      ).__bricklike;
      return game?.getHudState().runSparks ?? 0;
    });
    expect(before).toBe(3);

    await page.evaluate(() => {
      const game = (
        window as unknown as {
          __bricklike?: {
            debugAwardRunSparks(amount: number, reason: string): void;
            getHudState(): { runSparks?: number };
            restartWave(): void;
          };
        }
      ).__bricklike;
      if (!game) throw new Error('debug game handle is unavailable');
      game.restartWave();
      game.debugAwardRunSparks(3, 'boss');
    });

    const after = await page.evaluate(() => {
      const game = (
        window as unknown as {
          __bricklike?: { getHudState(): { runSparks?: number } };
        }
      ).__bricklike;
      return game?.getHudState().runSparks ?? 0;
    });
    expect(after).toBe(3);
  });
});

const VIEWPORTS = [
  { name: '320x568', width: 320, height: 568 },
  { name: '390x844', width: 390, height: 844 },
] as const;

test.describe('workshop layout', () => {
  for (const viewport of VIEWPORTS) {
    test(`${viewport.name}: menu strip and workshop fit without clipping`, async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await page.goto('/?debug=1&resetSave=1');
      await waitForMenu(page);
      await collapseDebugPanel(page);

      await expectNoDocumentScroll(page);
      await expect(page.locator('#workshop-button')).toBeVisible();
      await expectInsideViewport(page, '#campaign-button');
      await expectInsideViewport(page, '#endless-button');
      await expectInsideViewport(page, '#workshop-button');
      await expectInsideViewport(page, '.menu__modes');
      await expectInsideViewport(page, '.menu__footer');

      const structure = await page.evaluate(() => {
        const modes = document.querySelector('.menu__modes');
        const footer = document.querySelector('.menu__footer');
        return {
          modeIds: [...(modes?.children ?? [])].map((child) => child.id),
          workshopInFooter: Boolean(footer?.querySelector('#workshop-button')),
        };
      });
      expect(structure.modeIds).toEqual([
        'campaign-button',
        'endless-button',
        'workshop-button',
      ]);
      expect(structure.workshopInFooter).toBe(false);

      const card = await page.locator('#workshop-button').boundingBox();
      const footer = await page.locator('.menu__footer').boundingBox();
      expect(card).not.toBeNull();
      expect(footer).not.toBeNull();
      if (card && footer) {
        expect(card.width).toBeLessThanOrEqual(330);
        expect(card.height).toBeGreaterThanOrEqual(58);
        expect(card.y + card.height).toBeLessThanOrEqual(footer.y);
      }

      await page.locator('#workshop-button').click();
      await expect(page.locator('.workshop:not([hidden])')).toBeVisible();
      await expectNoDocumentScroll(page);
      await expectInsideViewport(page, '.workshop__panel');
      await expectInsideViewport(page, '#workshop-close');

      const list = page.locator('.workshop__list');
      const overflowY = await list.evaluate((element) => getComputedStyle(element).overflowY);
      expect(overflowY).toBe('auto');

      await page.locator('.workshop__toggle[data-mode="list"]').click();
      await expect(list).toHaveAttribute('data-mode', 'list');
      await page.locator('.workshop__toggle[data-mode="tree"]').click();
      await expect(list).toHaveAttribute('data-mode', 'tree');

      const lastCard = page.locator(CONDUCTOR);
      await lastCard.scrollIntoViewIfNeeded();
      await expect(lastCard).toBeVisible();

      await page.locator('#workshop-close').click();
      await expect(page.locator('.workshop')).toBeHidden();
      await expectNoDocumentScroll(page);
    });
  }
});
