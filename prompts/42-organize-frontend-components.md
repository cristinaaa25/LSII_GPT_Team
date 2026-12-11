# Organize frontend pages and components by feature

**Approved on:** 2026-12-10 (PR #55)
**Approved by:** merged by cristinaaa25 in PR #55
**Used for:** reorganizing a flat `frontend/src/components/` directory into feature-grouped route-level pages (`frontend/src/pages/<feature>/`) and reusable/sub-components (`frontend/src/components/<feature>/`) with colocated `__tests__/`, preserving git rename history and updating all imports, Jest mocks, and agent documentation without behavioural changes.

## Prompt

```text
Work on branch task/<ticket>-organize-frontend-components branched from an up-to-date develop (create/switch to it if not already on it; never work directly on develop or main). Only create/switch to the branch: DO NOT run `git commit` or `git push`. Instead, at the end, provide the proposed commit summary and description (following Conventional Commits and the NFR-07 AI-assisted trailer format). Keep everything written to the repository in English and strictly follow AGENTS.md, frontend/AGENTS.md, and the save-ai-prompt skill.

Goal: reorganize the frontend React UI into a clean separation between route-level pages (`frontend/src/pages/`) and reusable/sub-components (`frontend/src/components/`), both grouped by feature with colocated `__tests__/` directories, with zero functional or behavioural changes and nothing broken across the application or tests.

Scope and requirements:

1. Baseline check (before moving any files):
   - Run `npm run test` in `frontend/` first and record the exact number of test suites, individual tests passing, and coverage metrics (files, statements, branches, functions), so we can prove afterwards that every single test still runs and passes identically.

2. Target directory structure (use `git mv` to preserve git rename history):
   - Keep `frontend/src/__tests__/App.test.tsx` at `frontend/src/__tests__/App.test.tsx` (move it from `frontend/src/components/__tests__/App.test.tsx` if starting from flat `develop`).
   - Move the 16 route-level pages (mounted in `frontend/src/App.tsx`) and their 16 tests under `frontend/src/pages/`:
     - Root of `pages/` (1): `NotFoundPage.tsx` + `pages/__tests__/NotFoundPage.test.tsx`.
     - `pages/auth/` (3): `AuthCallbackPage`, `LoginPage`, `RegisterPage` + matching tests in `pages/auth/__tests__/`.
     - `pages/videos/` (4): `SearchPage`, `UploadPage`, `VideoCatalog`, `VideoDetailPage` + matching tests in `pages/videos/__tests__/`.
     - `pages/playlists/` (4): `HistoryPage`, `LikedVideosPage`, `PlaylistDetailPage`, `PlaylistsPage` + matching tests in `pages/playlists/__tests__/`.
     - `pages/subscriptions/` (1): `SubscriptionsPage` + matching test in `pages/subscriptions/__tests__/`.
     - `pages/profile/` (2): `ProfilePage`, `PublicProfilePage` + matching tests in `pages/profile/__tests__/`.
     - `pages/analytics/` (1): `AnalyticsPage` + matching test in `pages/analytics/__tests__/`.
   - Organize the remaining 21 reusable/sub-components and their 21 tests under `frontend/src/components/<feature>/` with colocated `__tests__/`:
     - `components/auth/` (2): `GoogleLoginButton`, `ProtectedRoute` + matching tests in `components/auth/__tests__/`.
     - `components/videos/` (6): `CommentSection`, `RelatedVideos`, `TagListEditor`, `VideoCard`, `VideoEditForm`, `VideoPlayer` + matching tests in `components/videos/__tests__/`.
     - `components/playlists/` (2): `PlaylistVideoGrid`, `SaveToPlaylistDropdown` + matching tests in `components/playlists/__tests__/`.
     - `components/subscriptions/` (1): `SubscribeButton` + matching test in `components/subscriptions/__tests__/`.
     - `components/analytics/` (2): `SortableVideoTable`, `ViewsOverTimeChart` + matching tests in `components/analytics/__tests__/`.
     - `components/layout/` (4): `Header`, `LanguageSelector`, `ScrollToTop`, `ThemeToggle` + matching tests in `components/layout/__tests__/`.
     - `components/ui/` (4): `Avatar`, `EmptyState`, `Icon`, `Skeleton` + matching tests in `components/ui/__tests__/`.
   - Remove any empty leftover directories (such as `frontend/src/components/__tests__/` or `frontend/src/components/profile/`).
   - Leave `context/`, `hooks/`, `i18n/`, `services/`, and `utils/` untouched (they already follow their own `__tests__/` layout).

3. Exhaustive import, path, and mock safety (nothing must break anywhere):
   - Carefully inspect and update EVERY static import, type import, re-export, dynamic `import(...)`, and CSS/asset relative import across the ENTIRE `frontend/` codebase (`src/App.tsx`, `src/main.tsx`, `src/__tests__/App.test.tsx`, all 16 pages, all 21 components, all 37 page/component tests, and any references from `context/`, `hooks/`, `services/`, `i18n/`, `utils/`, `types/`, `jest.setup.ts`, `jest.config.ts`, `vite.config.ts`, `tsconfig*.json`, or `eslint.config.js`).
   - Pay special attention to:
     - Cross-tree imports between `pages/<feature>/` and `components/<feature>/` (e.g. `../../components/ui/Icon`, `../../components/videos/VideoCard`, `../../components/analytics/ViewsOverTimeChart`).
     - Different depth for `pages/NotFoundPage.tsx` (1 level under `src/pages/`) vs `pages/<feature>/*.tsx` (2 levels under `src/`), and `pages/__tests__/NotFoundPage.test.tsx` (2 levels under `src/`) vs `pages/<feature>/__tests__/*.test.tsx` (3 levels under `src/`).
     - Relative depth changes for `hooks/`, `services/`, `context/`, `types/`, `utils/`, `i18n/`, and `styles/`.
     - Every relative string literal inside `jest.mock(...)`, `jest.unmock(...)`, `jest.doMock(...)`, `jest.requireActual(...)`, and `require(...)` across ALL test files so no mock silently resolves to an old or non-existent path.
   - Verify programmatically that every single rewritten relative specifier resolves to an existing file on disk, and run a repository-wide search across `frontend/` to confirm zero stale references to old flat `components/<ComponentName>`, old `components/__tests__/`, or moved pages under `components/` remain.
   - Do NOT change component logic, props, exports, routes, CSS, or test assertions (never skip, delete, or weaken any test to make it pass — only update import/mock paths).

4. Agent rules and skills (same PR, per AGENTS.md):
   - Update `frontend/AGENTS.md` ("Structure" section) to document both `src/pages/<feature>/` (plus `src/pages/NotFoundPage.tsx`) and `src/components/<feature>/`, their colocated `__tests__/` subfolders, and `src/__tests__/App.test.tsx`.
   - Update `.agents/skills/create-react-component/SKILL.md` so new route-level pages go under `src/pages/<feature>/<Name>.tsx` (`src/pages/<feature>/__tests__/<Name>.test.tsx`) and reusable/sub-components go under `src/components/<feature>/<Name>.tsx` (`src/components/<feature>/__tests__/<Name>.test.tsx`).

5. Verification, NFR-07 compliance, and handoff (NO commit):
   - Run `npm run test` in `frontend/`: confirm the EXACT same number of test suites (68/68) and individual tests (613/613) as the baseline are discovered and pass (0 failed, 0 skipped), with zero React `act(...)` or unexpected console warnings, and exact coverage parity above all thresholds (>= 75%, never lower them).
   - Run full TypeScript check and production build (`npm run build` in `frontend/`) with zero errors.
   - Run `npm run lint` in `frontend/` with zero errors/warnings.
   - Run `npx tsc --noEmit` in `e2e/` to confirm E2E specs remain clean.
   - Save this prompt in `prompts/42-organize-frontend-components.md` following `prompts/TEMPLATE.md` and the `save-ai-prompt` skill.
   - Do NOT commit or push the changes; instead, output the suggested commit summary and description (Conventional Commits for ticket `#42`, referencing `prompts/42-organize-frontend-components.md` and the `Co-Authored-By:` trailer).
```

## Notes

- Tool/model: Antigravity (Gemini 4 Neon).
- Used for task `#42` (`task/42-organize-frontend-components`).
- Pure structural refactor: separated 16 route-level pages into `frontend/src/pages/` (grouped by feature + root `NotFoundPage.tsx`) and 21 reusable/sub-components into `frontend/src/components/` (grouped by feature), with colocated `__tests__/` in every folder and `frontend/src/__tests__/App.test.tsx`.
- Verified exact baseline parity across Jest (68/68 suites, 613/613 tests, 0 console warnings, identical coverage), ESLint, Vite production build, and `e2e/` TypeScript type-checking.
