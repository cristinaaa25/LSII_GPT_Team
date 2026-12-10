import { test, expect } from '@playwright/test';
import { createUniqueUserData, registerUser } from '../helpers/auth';

test.describe('Comments, Replies and Likes (US-09, US-10)', () => {
  test('prompts unauthenticated user to log in before commenting', async ({ page }) => {
    await page.goto('/videos/1');

    const commentSection = page.getByRole('region', { name: 'Comments' });
    await expect(commentSection).toBeVisible();

    await expect(page.getByRole('link', { name: 'log in to comment' })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Add a comment' })).not.toBeVisible();
  });

  test('authenticated user can post a comment, reply to it, and like it', async ({ page }) => {
    const user = createUniqueUserData('commenter');
    await registerUser(page, user);

    // Go to seed video detail page
    await page.goto('/videos/1');

    const commentSection = page.getByRole('region', { name: 'Comments' });
    await expect(commentSection).toBeVisible();

    // 1. Post a new comment
    const commentForm = page.getByRole('form', { name: 'Add comment form' });
    const commentInput = commentForm.getByRole('textbox', { name: 'Add a comment' });
    await expect(commentInput).toBeVisible();

    const commentText = `Great video! Test comment ${Date.now()}`;
    await commentInput.fill(commentText);
    await commentForm.getByRole('button', { name: 'Comment', exact: true }).click();

    // Verify comment appears
    const commentArticle = page.getByRole('article', { name: `Comment by ${user.username}` }).first();
    await expect(commentArticle).toBeVisible();
    await expect(commentArticle).toContainText(commentText);

    // 2. Post a reply to the comment
    const replyTriggerButton = commentArticle.getByRole('button', { name: `Reply to comment by ${user.username}` });
    await replyTriggerButton.click();

    const replyForm = commentArticle.getByRole('form', { name: 'Reply form' });
    await expect(replyForm).toBeVisible();

    const replyInput = replyForm.getByRole('textbox', { name: 'Write a reply' });
    await expect(replyInput).toBeVisible();

    const replyText = `Thanks for sharing! Reply ${Date.now()}`;
    await replyInput.fill(replyText);
    await replyForm.getByRole('button', { name: 'Reply', exact: true }).click();

    // Verify reply is rendered
    await expect(commentArticle).toContainText(replyText);

    // 3. Like the comment
    const likeButton = commentArticle.getByRole('button', { name: `Like comment by ${user.username}` });
    await expect(likeButton).toHaveText('0');
    await likeButton.click();

    // Verify like count incremented
    await expect(likeButton).toHaveText('1');
  });

  test('authenticated user can edit and delete their own comment with persistence', async ({ page }) => {
    const user = createUniqueUserData('comment_edit');
    await registerUser(page, user);

    await page.goto('/videos/1');
    const commentSection = page.getByRole('region', { name: 'Comments' });
    await expect(commentSection).toBeVisible();

    // 1. Post a new comment
    const commentForm = page.getByRole('form', { name: 'Add comment form' });
    const originalText = `Original comment ${Date.now()}`;
    await commentForm.getByRole('textbox', { name: 'Add a comment' }).fill(originalText);
    await commentForm.getByRole('button', { name: 'Comment', exact: true }).click();

    const commentArticle = page.getByRole('article', { name: `Comment by ${user.username}` }).first();
    await expect(commentArticle).toBeVisible();
    await expect(commentArticle).toContainText(originalText);

    // 2. Edit the comment and verify persistence across reload
    await commentArticle.getByRole('button', { name: `Edit comment by ${user.username}` }).click();
    const editForm = commentArticle.getByRole('form', { name: 'Edit comment form' });
    const editedText = `Edited comment ${Date.now()}`;
    await editForm.getByRole('textbox', { name: 'Edit comment' }).fill(editedText);
    await editForm.getByRole('button', { name: 'Save', exact: true }).click();

    await expect(commentArticle).toContainText(editedText);

    await page.reload();
    await expect(commentArticle).toBeVisible();
    await expect(commentArticle).toContainText(editedText);

    // 3. Delete the comment with confirmation and verify it stays gone after reload
    await commentArticle.getByRole('button', { name: `Delete comment by ${user.username}` }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('heading', { name: 'Delete Comment' })).toBeVisible();
    await dialog.getByRole('button', { name: 'Delete', exact: true }).click();

    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole('article', { name: `Comment by ${user.username}` })).toHaveCount(0);

    await page.reload();
    await expect(page.getByRole('article', { name: `Comment by ${user.username}` })).toHaveCount(0);
  });
});
