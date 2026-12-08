import { expect, test, type Page } from '@playwright/test';
import { collapseDebugPanel, startPlay, waitForMenu } from './helpers';

async function unlockModsAndStart(page: Page): Promise<void> {
  await page.goto('/?debug=1&resetSave=1');
  await waitForMenu(page);
  await page.evaluate(() => {
    const game = (
      window as unknown as {
        __bricklike?: {
          debugAddSparks(amount: number): void;
          purchasePerkUnlock(id: string): { ok: boolean };
        };
      }
    ).__bricklike;
    if (!game) throw new Error('debug game handle is unavailable');
    game.debugAddSparks(500);
    for (const id of ['laser_focus', 'overcharge']) {
      if (!game.purchasePerkUnlock(id).ok) throw new Error(`could not buy ${id}`);
    }
  });
  await startPlay(page);
}

test.describe('level-up evolutions', () => {
  test('shows the mod strip, chooses one and locks the same perk', async ({ page }) => {
    await unlockModsAndStart(page);
    await collapseDebugPanel(page);

    await page.evaluate(() => {
      const game = (
        window as unknown as {
          __bricklike?: {
            debugGrantPerk(id: string): void;
            debugAddXp(amount: number): void;
          };
        }
      ).__bricklike;
      if (!game) throw new Error('debug game handle is unavailable');
      game.debugGrantPerk('prism_laser');
      game.debugAddXp(10);
    });

    const overlay = page.locator('.levelup:not([hidden])');
    await expect(overlay).toBeVisible();
    await expect(overlay.locator('.levelup__card')).toHaveCount(3);
    const evolution = overlay.locator('.levelup__evolution');
    await expect(evolution).toBeVisible();
    await expect(evolution).toContainText('Laser Focus');
    await expect(evolution).toContainText('Uses your level-up');
    await expect(evolution).toContainText('Locks other Prism Laser mods');

    // Arrow cycles to the second owned branch.
    await evolution.locator('.levelup__evolution-next').click();
    await expect(evolution).toContainText('Overcharge');
    await evolution.locator('.levelup__evolution-prev').click();
    await expect(evolution).toContainText('Laser Focus');

    await page.keyboard.press('4');
    await expect(overlay).toBeHidden();

    // The debug strip hides the top bar; reveal it so the perks control is in
    // its real position, above the play field.
    await page.evaluate(() => {
      document.documentElement.removeAttribute('data-debug');
      const debug = document.getElementById('debug-panel');
      if (debug) debug.style.display = 'none';
    });
    await expect(page.locator('.hud__bar .hud__perks')).toBeVisible();
    const perksBox = await page.locator('.hud__perks').boundingBox();
    const barBox = await page.locator('.hud__bar').boundingBox();
    expect(perksBox).not.toBeNull();
    expect(barBox).not.toBeNull();
    if (perksBox && barBox) {
      expect(perksBox.y).toBeGreaterThanOrEqual(barBox.y - 1);
      expect(perksBox.y + perksBox.height).toBeLessThanOrEqual(
        barBox.y + barBox.height + 1,
      );
    }
    await page.locator('.hud__perks').click();
    await expect(page.locator('.hud__perk-popover')).toContainText(
      'Prism Laser · Laser Focus',
    );

    // The same base perk is locked for the rest of the run.
    await page.evaluate(() => {
      const game = (
        window as unknown as {
          __bricklike?: { debugAddXp(amount: number): void };
        }
      ).__bricklike;
      if (!game) throw new Error('debug game handle is unavailable');
      game.debugAddXp(20);
    });
    await expect(overlay).toBeVisible();
    await expect(overlay.locator('.levelup__card')).toHaveCount(3);
    await expect(overlay.locator('.levelup__evolution')).toBeHidden();
  });
});
