import { test, expect } from '@playwright/test';
import { createUniqueUserData, registerUser } from '../helpers/auth';

test.describe('Liked videos playlist', () => {
  test('redirects anonymous users away from /playlists/liked', async ({ page }) => {
    await page.goto('/playlists/liked');
    await expect(page).toHaveURL(/\/login/);
  });

  test('likes a video, verifies it in Liked videos, removes it, and checks video page state', async ({ page }) => {
    const user = createUniqueUserData('liked');
    await registerUser(page, user);

    // Open the first catalog video without assuming the total number of seed videos
    const firstCard = page.getByRole('region', { name: 'Video catalog' }).locator('article').first();
    const videoTitle = await firstCard.getAttribute('aria-label');
    expect(videoTitle).toBeTruthy();

    await firstCard.getByRole('link').first().click();
    await expect(page).toHaveURL(/\/videos\/\d+/);
    const videoUrl = page.url();

    // Scope <video> to the Video player region (related cards render hidden preview <video> elements)
    const videoEl = page.getByRole('region', { name: 'Video player' }).locator('video');
    await expect(videoEl).toBeVisible();

    // Like the video
    const likeButton = page.getByRole('button', { name: 'Like video' });
    await likeButton.click();
    await expect(page.getByRole('button', { name: 'Unlike video' })).toHaveAttribute('aria-pressed', 'true');

    // Open Playlists -> Liked videos card is shown and links to /playlists/liked
    await page.getByRole('button', { name: 'User menu' }).click();
    await page.locator('header').getByRole('link', { name: 'Playlists', exact: true }).click();
    await expect(page).toHaveURL('/playlists');

    const likedCardLink = page.getByRole('link', { name: 'Liked videos', exact: true });
    await expect(likedCardLink).toBeVisible();
    await likedCardLink.click();
    await expect(page).toHaveURL('/playlists/liked');

    const likedRegion = page.getByRole('region', { name: 'Liked videos' });
    await expect(likedRegion.getByRole('article', { name: videoTitle! })).toBeVisible();

    // Remove from Liked videos -> empty state shown
    await page.getByRole('button', { name: `Remove from Liked videos: ${videoTitle}` }).click();
    await expect(page.getByText('Videos you like will appear here')).toBeVisible();

    // Return to the video page -> it shows as not liked
    await page.goto(videoUrl);
    await expect(page.getByRole('region', { name: 'Video player' }).locator('video')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Like video' })).toHaveAttribute('aria-pressed', 'false');
  });
});
