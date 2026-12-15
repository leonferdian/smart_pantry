import { expect, test } from '@playwright/test';

test.describe('Smart Pantry E2E', () => {
  test.beforeEach(async ({ request }) => {
    const res = await request.post('http://127.0.0.1:3001/api/__test/reset');
    expect(res.ok()).toBe(true);
  });

  test('adds an item, toggles status to opened, and updates countdown and urgency badges', async ({
    page
  }) => {
    await page.goto('/');

    // 1. Add Whole Organic Milk (10d default sealed -> Fresh)
    await page.getByTestId('open-add-modal-btn').click();
    await page.getByTestId('category-select').selectOption('milk_dairy');
    await page.getByTestId('item-name-input').fill('Whole Organic Milk');
    await page.getByTestId('brand-input').fill('Horizon');
    await page.getByTestId('measurement-input').fill('1 L');
    await page.getByTestId('submit-item-btn').click();

    const milkCard = page.locator(
      '[data-testid="pantry-item-card"][data-item-name="Whole Organic Milk"]'
    );
    await expect(milkCard).toBeVisible();
    await expect(milkCard.getByTestId('status-badge')).toHaveText('sealed');
    await expect(milkCard.getByTestId('urgency-badge')).toHaveText('Fresh');
    await expect(milkCard.getByTestId('countdown-badge')).toContainText(/^(10|11)d left$/);

    // Toggle status to opened -> milk drops to 3 days post-opening
    await milkCard.getByTestId('mark-opened-btn').click();
    await expect(milkCard.getByTestId('status-badge')).toHaveText('opened');
    await expect(milkCard.getByTestId('countdown-badge')).toHaveText('3d left');

    // 2. Add Chicken Breast (5d default sealed -> Fresh), open -> drops to 48h (Expiring in 48h)
    await page.getByTestId('open-add-modal-btn').click();
    await page.getByTestId('category-select').selectOption('meat_poultry');
    await page.getByTestId('item-name-input').fill('Chicken Breast');
    await page.getByTestId('submit-item-btn').click();

    const chickenCard = page.locator(
      '[data-testid="pantry-item-card"][data-item-name="Chicken Breast"]'
    );
    await expect(chickenCard).toBeVisible();
    await expect(chickenCard.getByTestId('urgency-badge')).toHaveText('Fresh');

    await chickenCard.getByTestId('mark-opened-btn').click();
    await expect(chickenCard.getByTestId('status-badge')).toHaveText('opened');
    await expect(chickenCard.getByTestId('urgency-badge')).toHaveText('Expiring in 48h');
    await expect(chickenCard.getByTestId('countdown-badge')).toHaveText('48h left');
  });

  test('filters pantry items by storage zone', async ({ page }) => {
    await page.goto('/');

    const seedItems = [
      { name: 'Greek Yogurt', category: 'milk_dairy', zone: 'fridge' },
      { name: 'Frozen Blueberries', category: 'frozen_meals', zone: 'freezer' },
      { name: 'Jasmine Rice', category: 'pantry_dry', zone: 'pantry' }
    ] as const;

    for (const item of seedItems) {
      await page.getByTestId('open-add-modal-btn').click();
      await page.getByTestId('category-select').selectOption(item.category);
      await page.getByTestId('zone-select').selectOption(item.zone);
      await page.getByTestId('item-name-input').fill(item.name);
      await page.getByTestId('submit-item-btn').click();
      await expect(
        page.locator(`[data-testid="pantry-item-card"][data-item-name="${item.name}"]`)
      ).toBeVisible();
    }

    // Filter to Fridge
    await page.getByTestId('zone-filter-fridge').click();
    await expect(page.getByTestId('pantry-item-card')).toHaveCount(1);
    await expect(page.getByText('Greek Yogurt')).toBeVisible();

    // Filter to Freezer
    await page.getByTestId('zone-filter-freezer').click();
    await expect(page.getByTestId('pantry-item-card')).toHaveCount(1);
    await expect(page.getByText('Frozen Blueberries')).toBeVisible();

    // Filter to Pantry
    await page.getByTestId('zone-filter-pantry').click();
    await expect(page.getByTestId('pantry-item-card')).toHaveCount(1);
    await expect(page.getByText('Jasmine Rice')).toBeVisible();

    // Return to All Zones
    await page.getByTestId('zone-filter-all').click();
    await expect(page.getByTestId('pantry-item-card')).toHaveCount(3);
  });

  test.describe('barcode fallback', () => {
    test.use({ serviceWorkers: 'block' });

    test('gracefully falls back to manual entry when barcode lookup is unfound or offline', async ({
      page
    }) => {
      await page.route('**/api/barcode/**', async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            found: false,
            source: 'fallback',
            offline: true,
            barcode: '9999999999999',
            product: null
          })
        });
      });

      await page.goto('/');
      await page.getByTestId('open-add-modal-btn').click();

      await page.getByTestId('barcode-input').fill('9999999999999');
      await page.getByTestId('barcode-lookup-btn').click();

      await expect(page.getByTestId('barcode-feedback')).toContainText('offline fallback');

      await page.getByTestId('item-name-input').fill('Manual Oat Milk');
      await page.getByTestId('submit-item-btn').click();

      const card = page.locator(
        '[data-testid="pantry-item-card"][data-item-name="Manual Oat Milk"]'
      );
      await expect(card).toBeVisible();
      await expect(card).toContainText('9999999999999');
    });
  });
});
