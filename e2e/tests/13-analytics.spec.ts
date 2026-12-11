import { test, expect } from '@playwright/test';
import path from 'path';
import { createUniqueUserData, registerUser } from '../helpers/auth';

test.describe('Channel Analytics (US-11)', () => {
  test('redirects anonymous users away from /analytics', async ({ page }) => {
    await page.goto('/analytics');
    await expect(page).toHaveURL(/\/login/);
  });

  test('shows empty state without videos and displays metrics after uploading and watching a video', async ({
    page,
  }) => {
    const user = createUniqueUserData('analytics');
    await registerUser(page, user);

    // 1. Open Analytics from the user menu -> empty state for a new user
    await page.getByRole('button', { name: 'User menu' }).click();
    await page.locator('header').getByRole('link', { name: 'Analytics', exact: true }).click();
    await expect(page).toHaveURL('/analytics');
    await expect(page.getByRole('heading', { name: 'No video analytics yet' })).toBeVisible();

    // 2. Navigate to upload from the empty-state CTA and publish a video
    await page.getByRole('link', { name: 'Upload your first video' }).click();
    await expect(page).toHaveURL('/upload');

    const videoFilePath = path.join(__dirname, '../fixtures/sample-video.mp4');
    const title = `Analytics Test Video ${Date.now()}`;

    await page.getByLabel('Video File').setInputFiles(videoFilePath);
    await page.getByLabel('Title').fill(title);
    await page.getByLabel('Description').fill('Video uploaded to verify channel analytics metrics.');

    // Listen for the view BEFORE the redirect to /videos/:id in case autoplay triggers it immediately
    const viewRegistered = page.waitForResponse(
      (res) => res.url().includes('/views') && res.request().method() === 'POST' && res.status() === 200
    );
    await page.getByRole('button', { name: 'Upload Video' }).click();

    await expect(page).toHaveURL(/\/videos\/\d+/, { timeout: 20000 });
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();

    // Scope <video> to the Video player region (related cards may add hidden preview <video> elements)
    const videoEl = page.getByRole('region', { name: 'Video player' }).locator('video');
    await expect(videoEl).toBeVisible();
    await videoEl.evaluate((el: HTMLVideoElement) => el.dispatchEvent(new Event('play')));
    await viewRegistered;

    // 3. Like and comment on the uploaded video
    await page.getByRole('button', { name: 'Like video' }).click();
    await expect(page.getByRole('button', { name: 'Unlike video' })).toHaveAttribute('aria-pressed', 'true');

    const commentForm = page.getByRole('form', { name: 'Add comment form' });
    await commentForm.getByRole('textbox', { name: 'Add a comment' }).fill('First analytics comment');
    await commentForm.getByRole('button', { name: 'Comment', exact: true }).click();
    await expect(page.getByRole('article', { name: `Comment by ${user.username}` }).first()).toContainText(
      'First analytics comment'
    );

    // 4. Return to Analytics and verify KPIs, views chart, and per-video table
    await page.getByRole('button', { name: 'User menu' }).click();
    await page.locator('header').getByRole('link', { name: 'Analytics', exact: true }).click();
    await expect(page).toHaveURL('/analytics');

    await expect(page.getByRole('heading', { level: 1, name: 'Channel Analytics' })).toBeVisible();
    await expect(page.getByTestId('kpi-total-videos')).toHaveText('1');
    await expect(page.getByTestId('kpi-total-views')).toHaveText('1');
    await expect(page.getByTestId('kpi-total-likes')).toHaveText('1');
    await expect(page.getByTestId('kpi-total-comments')).toHaveText('1');

    await expect(page.getByRole('heading', { name: 'Views Over Time (Last 30 Days)' })).toBeVisible();
    await expect(page.getByTestId('views-chart-container')).toBeVisible();

    const table = page.getByRole('table', { name: 'Per-video analytics' });
    await expect(table).toBeVisible();
    await expect(table.getByRole('link', { name: title })).toBeVisible();
  });
});
