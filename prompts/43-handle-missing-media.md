# Handle missing or unreadable media files

**Approved on:** 2026-12-11 (PR #56)
**Approved by:** merged by cristinaaa25 in PR #56
**Used for:** graceful missing-media handling across the backend store importer (skipping store entries missing `.mp4` and nulling missing `.webp` thumbnails), the custom HTML5 video player (`onError` overlay with retry), and video thumbnail `<img>` fallbacks across the frontend.

## Prompt

```text
Work on a new branch task/<ticket>-handle-missing-media from an up-to-date develop (never work directly on develop or main). Only create/switch to the branch: DO NOT run `git commit` or `git push`. Instead, at the end, provide the proposed commit summary and description (following Conventional Commits and the NFR-07 AI-assisted trailer format). Keep everything written to the repository in English and strictly follow AGENTS.md, backend/AGENTS.md, frontend/AGENTS.md, and the save-ai-prompt skill.

Goal: handle missing or unreadable media files gracefully across the video store importer, the video player, and video thumbnail displays so users never see a broken player stuck on a dead Play button, broken image icons, or store videos imported without their `.mp4` file.

Scope and requirements:

1. Video player error handling (`frontend/src/components/videos/VideoPlayer.tsx`):
   - Handle the `<video>` element's `onError` event with an explicit error state (reset automatically whenever `src` changes).
   - When a video fails to load (e.g. 404 missing `.mp4` or network/decode error):
     - Hide the centre big-play button and playback controls that cannot work.
     - Render an accessible, themed overlay (`role="alert"`) inside the dark player container with a clear message (i18n in `en.json`, `es.json`, `ca.json`, e.g. "This video could not be loaded" / "No se pudo cargar el vídeo" / "No s'ha pogut carregar el vídeo") and a "Try again" button that clears the error state and reloads the `<video>` element (`video.load()`).
     - Ensure dark/light theme readability, keyboard accessibility, and zero regressions on existing playback/shortcut/view-tracking behaviour.
   - Add Jest + RTL tests in `frontend/src/components/videos/__tests__/VideoPlayer.test.tsx` covering:
     - Firing `error` on `<video>` shows the localized error overlay and hides the big-play button.
     - Clicking "Try again" clears the error and calls `load()` on the `<video>` element.
     - Changing the `src` prop resets the error state.

2. Store importer media validation (`backend/src/main/java/com/tecnocampus/LS2/protube_back/services/VideoStoreImporter.java`):
   - Before importing a `<id>.json` file, verify that the matching `<id>.mp4` exists as a non-empty regular file in the same store directory (`Files.isRegularFile(...)` and `Files.size(...) > 0`).
   - If the `.mp4` file is missing or empty, log a clear warning (`LOG.warn`) and skip importing that video (do not insert a broken DB row and do not count it as imported).
   - Check whether `<id>.webp` exists as a regular file; if it does not exist, still import the video (since the `.mp4` is valid) but set `thumbnailUrl` to `null` so the frontend displays its clean placeholder instead of a 404 image.
   - Update existing unit/integration tests that exercise `VideoStoreImporter` (e.g. `VideoStoreImporterTest.java`, `AppStartupRunnerTest.java` if applicable) so valid test fixtures include a non-empty `<id>.mp4` (and `<id>.webp` where thumbnail assertions expect it), and add dedicated tests proving:
     - A `<id>.json` without `<id>.mp4` is skipped and not persisted.
     - A `<id>.json` with an empty (0-byte) `<id>.mp4` is skipped and not persisted.
     - A `<id>.json` with a valid `<id>.mp4` but missing `<id>.webp` is imported with `thumbnailUrl == null`.

3. Thumbnail fallback on broken images (frontend):
   - Add `onError` fallback handling to video thumbnail `<img>` tags so a 404/broken thumbnail gracefully falls back to the existing clean placeholder instead of showing a broken browser image icon (resetting error state whenever the thumbnail URL prop changes):
     - `frontend/src/components/videos/VideoCard.tsx` (fall back to the existing `.pt-thumb-placeholder`).
     - `frontend/src/components/videos/RelatedVideos.tsx` (fall back to a matching clean placeholder).
     - `frontend/src/pages/playlists/PlaylistsPage.tsx` (fall back to the existing card icon placeholder when a playlist cover thumbnail fails to load).
     - `frontend/src/components/analytics/SortableVideoTable.tsx` (fall back cleanly if a row thumbnail fails to load).
   - Add Jest + RTL tests verifying the broken-image fallback (`fireEvent.error(img)`) in `VideoCard.test.tsx`, `RelatedVideos.test.tsx`, `PlaylistsPage.test.tsx`, and `SortableVideoTable.test.tsx`.

4. Verification, NFR-07 compliance, and handoff (NO commit):
   - Backend (`backend/`): run `mvn clean verify` and confirm all tests and JaCoCo coverage thresholds pass (>= 75% bundle / >= 50% class).
   - Frontend (`frontend/`): run `npm run test` (all tests pass with 0 React `act(...)` or unexpected console warnings, coverage >= 75%, `locales.test.ts` green across `en`/`es`/`ca`), `npm run lint` (0 errors/warnings), and `npm run build` (0 errors).
   - Save this prompt in `prompts/<ticket>-handle-missing-media.md` (next free two-digit number in `prompts/`) following `prompts/TEMPLATE.md` and the `save-ai-prompt` skill.
   - Do NOT commit or push; instead, output the suggested commit summary and description (Conventional Commits for `#<ticket>`, referencing `prompts/<ticket>-handle-missing-media.md` and the `Co-Authored-By:` trailer).
```

## Notes

- Tool/model: Antigravity (Gemini 4 Neon).
- Used for task `#43` (`task/43-handle-missing-media`).
- `VideoStoreImporter` validates `<id>.mp4` (regular non-empty file) and `<id>.webp` (optional; `null` thumbnail when missing) during startup import without adding per-request disk I/O.
- `VideoPlayer` displays a themed `.pt-player-error` overlay (`role="alert"`) on `<video>` error with a localized retry action, and video thumbnails in `VideoCard`, `RelatedVideos`, `PlaylistsPage`, and `SortableVideoTable` fall back cleanly to placeholders on `<img>` error.
