# Complete test coverage and E2E gaps

**Approved on:** 2026-12-10 (PR #54)
**Approved by:** merged by cristinaaa25 in PR #54
**Used for:** closing remaining E2E (Playwright) and frontend unit test (Jest + RTL) gaps, improving branch coverage on targeted modules, and eliminating React `act(...)` console warnings without lowering thresholds.

## Prompt

```text
Work on a new branch task/<ticket>-complete-test-coverage from an up-to-date develop (or the current task branch if already created). Keep everything written to the repository in English, use small Conventional Commits, and follow AGENTS.md, frontend/AGENTS.md, and backend/AGENTS.md.

Goal: close all remaining test gaps across E2E (Playwright) and frontend unit tests (Jest + React Testing Library) without lowering any coverage thresholds, while keeping test console output completely clean (zero React act(...) warnings).

Scope and requirements:

1. Frontend test hygiene (zero console warnings):
   - Ensure the full Jest suite (`npm run test`) passes with zero React `act(...)` or unexpected `console.error` warnings (including `VideoPlayer.test.tsx` and `App.test.tsx`).

2. Priority 1 — E2E test for Analytics (US-11, Must have in REQUIREMENT.md):
   - Add `e2e/tests/13-analytics.spec.ts` covering:
     - Unauthenticated users visiting `/analytics` are redirected to `/login`.
     - A newly registered user with no uploaded videos sees the analytics empty state without errors.
     - After uploading a video and watching it (and interacting with it), `/analytics` displays the summary metrics, views chart, and the uploaded video row in the table with non-error state.
   - Follow existing E2E conventions: do not depend on a fixed number of seed videos, use unique users via `e2e/helpers/auth.ts`, and scope `<video>` queries to the `"Video player"` region.

3. Priority 2 — E2E tests for uncovered post-MVP user flows:
   - Video deletion (extend `e2e/tests/06-video-metadata.spec.ts`):
     - Non-owners do not see the delete action.
     - Owner uploads a video, deletes it through the UI confirmation flow, is redirected, and navigating to that video URL shows the not-found state.
   - Comment edit and delete (extend `e2e/tests/05-comments.spec.ts`):
     - Comment author edits an existing comment, sees the updated text, and confirms it persists after a page reload.
     - Comment author deletes the comment and confirms it disappears from the comment list (and stays gone after reload).
   - Catalog category filter and sorting (add `e2e/tests/14-catalog-filters-i18n-errors.spec.ts`):
     - Upload or rely on known categories without assuming seed video counts; click a category chip -> URL updates with `?category=...` and filters visible videos; click "All" -> filter clears.
     - Change the sort dropdown -> URL updates with `?sort=...` and persists across reload.
   - Language selector / i18n (EN / ES / CA):
     - Switch language from the header selector (`en` -> `es` -> `ca` -> `en`), verify navigation/UI strings and known category labels update, and verify the selected language survives a page reload.
   - Generic 404 page (`NotFoundPage`):
     - Visiting an unknown route (e.g. `/this-route-does-not-exist`) renders the 404 page while keeping the header/search visible, and clicking "Back to home" navigates back to `/`.
   - Login rate limit (`429 Too Many Requests`, extend `e2e/tests/01-auth.spec.ts`):
     - Register a dedicated throwaway user with a unique email/username, submit 5 failed login attempts for that account (staying well under the 50/IP global limit so no other test is impacted), and verify the 6th attempt shows the rate-limit error message in the UI.

4. Priority 3 — Missing frontend unit tests & low-branch coverage:
   - Add `frontend/src/components/__tests__/PlaylistVideoGrid.test.tsx`.
   - Add `frontend/src/context/__tests__/ThemeProvider.test.tsx`.
   - Improve meaningful branch coverage (error/edge paths, no trivial tests) in:
     - `frontend/src/services/authService.ts`
     - `frontend/src/context/AuthProvider.tsx`
     - `frontend/src/hooks/useLikedVideos.ts`
     - `frontend/src/hooks/useCategories.ts`
     - `frontend/src/components/PlaylistDetailPage.tsx`

5. Verification & NFR-07 compliance:
   - Run `npm run test`, `npm run lint`, and `npm run build` in `frontend/` and verify all tests pass with 0 console warnings and coverage above all thresholds (>= 75% global).
   - Run TypeScript type-checking on `e2e/` (`npx tsc --noEmit`) and run the Playwright E2E suite if the application stack is running.
   - Verify backend test suite & JaCoCo (`mvn clean verify` in `backend/`) if Maven is available.
   - Save this prompt in `prompts/41-complete-test-coverage-and-e2e.md` following `prompts/TEMPLATE.md`.
```

## Notes

- Tool/model: Antigravity (Gemini 4 Neon).
- Used for task `#41` (`task/41-complete-test-coverage`).
- Fixed React `act(...)` warnings in `VideoPlayer.test.tsx` (wrapping direct `video.volume = 0.5` mutation) and `App.test.tsx` (awaiting initial catalog loads before finishing tests).
- The login rate-limit E2E test uses a dedicated throwaway account (5 failures) so it never exhausts the 50-attempt per-IP limit used across the rest of the E2E suite.
- Video deletion in `VideoDetailPage` redirects to `/users/:username` (the owner's public profile), which the E2E test asserts before verifying 404 on the deleted video URL.
