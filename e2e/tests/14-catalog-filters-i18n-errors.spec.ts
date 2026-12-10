import { test, expect } from '@playwright/test';
import path from 'path';
import { createUniqueUserData, registerUser } from '../helpers/auth';

test.describe('Catalog filters, language selector (i18n), and generic 404', () => {
  test('filters catalog by category chip and sorts with URL persistence', async ({ page }) => {
    const user = createUniqueUserData('catfilter');
    await registerUser(page, user);

    // Upload a video with a known category so the test does not assume seed video categories or counts
    await page.locator('header').getByRole('link', { name: 'Upload' }).click();
    const videoFilePath = path.join(__dirname, '../fixtures/sample-video.mp4');
    const title = `Tech Filter Video ${Date.now()}`;

    await page.getByLabel('Video File').setInputFiles(videoFilePath);
    await page.getByLabel('Title').fill(title);
    await page.getByLabel('Description').fill('Uploaded to test catalog category filter and sort.');
    await page.getByLabel('Category').selectOption('Technology');
    await page.getByRole('button', { name: 'Upload Video' }).click();
    await expect(page).toHaveURL(/\/videos\/\d+/, { timeout: 20000 });

    // Return home and filter by Technology
    await page.goto('/');
    const catalog = page.getByRole('region', { name: 'Video catalog' });
    await expect(catalog).toBeVisible();

    const techChip = catalog.getByRole('button', { name: /^Technology\s+\d+/ });
    await expect(techChip).toBeVisible();
    await techChip.click();

    await expect(page).toHaveURL(/[?&]category=Technology/);
    await expect(catalog.getByRole('article', { name: title })).toBeVisible();

    // Reset category filter with "All"
    await catalog.getByRole('button', { name: 'All', exact: true }).click();
    await expect(page).not.toHaveURL(/[?&]category=/);

    // Sort by views and verify persistence across reload
    const sortSelect = catalog.getByRole('combobox', { name: 'Sort videos' });
    await sortSelect.selectOption('views');
    await expect(page).toHaveURL(/[?&]sort=views/);

    await page.reload();
    await expect(page.getByRole('combobox', { name: 'Sort videos' })).toHaveValue('views');
  });

  test('switches UI language between EN, ES and CA and persists across reload', async ({ page }) => {
    // Ensure a known translatable category ("Technology") exists in the catalog even when run in isolation
    const user = createUniqueUserData('i18n');
    await registerUser(page, user);
    await page.locator('header').getByRole('link', { name: 'Upload' }).click();
    await page.getByLabel('Video File').setInputFiles(path.join(__dirname, '../fixtures/sample-video.mp4'));
    await page.getByLabel('Title').fill(`I18n Category Video ${Date.now()}`);
    await page.getByLabel('Description').fill('Uploaded to verify translated category chips.');
    await page.getByLabel('Category').selectOption('Technology');
    await page.getByRole('button', { name: 'Upload Video' }).click();
    await expect(page).toHaveURL(/\/videos\/\d+/, { timeout: 20000 });

    await page.goto('/');
    await expect(page.getByPlaceholder('Search videos')).toBeVisible();
    await expect(page.getByRole('combobox', { name: 'Sort videos' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'All', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Technology\s+\d+/ })).toBeVisible();

    // Switch EN -> ES
    await page.locator('header').getByRole('button', { name: 'Language', exact: true }).click();
    await page.getByRole('menuitemradio', { name: /Español/ }).click();

    await expect(page.getByPlaceholder('Buscar vídeos')).toBeVisible();
    await expect(page.getByRole('combobox', { name: 'Ordenar vídeos' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Todos', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Tecnología\s+\d+/ })).toBeVisible();

    // Verify Spanish persists across reload
    await page.reload();
    await expect(page.getByPlaceholder('Buscar vídeos')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Todos', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Tecnología\s+\d+/ })).toBeVisible();

    // Switch ES -> CA
    await page.locator('header').getByRole('button', { name: 'Idioma', exact: true }).click();
    await page.getByRole('menuitemradio', { name: /Català/ }).click();

    await expect(page.getByPlaceholder('Cerca vídeos')).toBeVisible();
    await expect(page.getByRole('combobox', { name: 'Ordena els vídeos' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Tots', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Tecnologia\s+\d+/ })).toBeVisible();

    // Switch CA -> EN
    await page.locator('header').getByRole('button', { name: 'Idioma', exact: true }).click();
    await page.getByRole('menuitemradio', { name: /English/ }).click();

    await expect(page.getByPlaceholder('Search videos')).toBeVisible();
    await expect(page.getByRole('combobox', { name: 'Sort videos' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'All', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Technology\s+\d+/ })).toBeVisible();
  });

  test('displays generic 404 page for unknown routes and navigates back home', async ({ page }) => {
    await page.goto('/this-route-does-not-exist');

    await expect(page.getByRole('search')).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Page Not Found' })).toBeVisible();
    await expect(
      page.getByText('The page you are looking for does not exist or may have been moved.')
    ).toBeVisible();

    const backHome = page.getByRole('link', { name: 'Back to home' });
    await expect(backHome).toBeVisible();
    await backHome.click();

    await expect(page).toHaveURL('/');
    await expect(page.getByRole('region', { name: 'Video catalog' })).toBeVisible();
  });
});
