# Related video cards: edge-to-edge thumbnails, hover previews and the preview fallback

**Approved on:** pending (PR #<n>)
**Approved by:** pending team review
**Used for:** fixing the duration badge and thumbnail layout of the related-video cards (PR #45), adding the
feed's hover preview to them through a shared hook, and dropping the `<id>.mp4` hover-preview fallback (PR #44).

## Prompt

```
Fix the related-video cards beside the player on /videos/:id (RelatedVideos.tsx, from PR #45) and a small bug from
PR #44 (hover previews).
1. The duration badge is a direct child of the Bootstrap `.ratio` div, so `.ratio > *` stretches it over the whole
   thumbnail and its text shows at the top centre instead of bottom-right. Keep the badge outside any `.ratio` box.
2. The thumbnail must fill the card frame to its edges (top, bottom and left, no gap, full card height), clipped by
   the card's rounded corners (`.pt-related-card` / `.pt-card` already have `overflow: hidden`). Use object-fit:
   cover, keep a fixed thumbnail width (9.5rem, 8rem under 400px) and the duration badge at the bottom-right of the
   thumbnail. Today it is a 16:9 box vertically centred with gaps above and below.
3. Hover preview like the feed cards (VideoCard): muted preview after 400 ms of hover, only one at a time
   (previewCoordinator), respecting canHoverPreview (hover devices, no reduced motion). Extract the hover-preview
   logic from VideoCard into a shared hook `src/hooks/useHoverPreview.ts` and use it in both components instead of
   duplicating it.
4. preview.ts: `resolvePreviewSrc` falls back to `${video.id}.mp4` when there is no thumbnail, but the database id is
   not the stored file name, so it always 404s. Return null and render no <video> in that case.
Tests: hook tests (delay, leave before delay, no hover / reduced motion, one at a time, media error, unmount),
hover preview in RelatedVideos, badge not inside `.ratio`, no preview video without videoUrl or thumbnail; keep the
existing VideoCard tests passing. Run npm test, lint, prettier --check and build, then check /videos/93 in Docker
in light and dark mode.
```

## Notes

- Tool/model: Claude Code.
- Bug found while reviewing #44/#45 in Docker: the badge measured 152x104 (the whole thumbnail) at 1440px.
- `useHoverPreview(video)` returns `previewSrc`, `videoRef`, `isPreviewVisible` and the `onMouseEnter`,
  `onMouseLeave` and `onVideoError` handlers; `VideoCard` behaves as before (its tests are unchanged).
- Each related video is now a `RelatedVideoCard` (inside `RelatedVideos.tsx`) so every card can call the hook.
  CSS: `.pt-related-thumb` (fixed width, stretches to the card height, 16:9 minimum height) and
  `.pt-related-thumb-media` (absolute, `object-fit: cover`) for the image, placeholder and preview video.
- Checked in Docker on `/videos/93` at 1526px, light and dark: thumbnail 152x104 flush with the card's left, top and
  bottom edges, rounded by the 14px card radius, badge at the bottom-right; hovering plays a muted preview and
  moving to another card stops the first one.
