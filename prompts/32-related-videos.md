# Related videos on the video page

**Approved on:** pending (PR #<n>)
**Approved by:** pending team review
**Used for:** adding `GET /api/videos/{id}/related?size=8` ranked by shared tags (x2) and categories (x1) then views with self-exclusion and view-count filling in a single portable query, plus responsive compact related-video cards beside the player on desktop and below it on mobile.

## Prompt

```
Show related videos on the video page.
1. GET /api/videos/{id}/related?size=8: other videos ranked by shared tags (x2) and categories (x1), then most
   viewed; never the video itself; fill with the most viewed videos if there are not enough. Portable SQL, no N+1.
2. Frontend: list of compact cards beside the player on desktop and below it on mobile, with loading/empty states.
Tests: ranking, exclusion of itself, filling, 404 for unknown id, and the frontend list.
```

## Notes

- Tool/model: Antigravity (Gemini 4 Hydrogen).
- Backend query (`VideoRepository.findRelatedVideos`) uses a single portable JPQL constructor query joining `v.uploader` (no N+1) and ordering by `2 * COUNT(DISTINCT LOWER(shared tags)) + COUNT(DISTINCT LOWER(shared categories))` descending, then `v.viewCount` descending and `v.id` descending, excluding `:videoId`. Because zero-overlap videos score `0`, remaining slots up to `size` are filled automatically with the most viewed videos in the same query.
- `VideoService.getRelatedVideos` validates `id` and `size` (`1..100`) and verifies `videoRepository.existsById(id)` first (`404 Not Found` for unknown IDs).
- Frontend adds `videoService.getRelatedVideos`, `useRelatedVideos`, `RelatedVideos` (compact cards with thumbnail/placeholder, duration badge, title, author link, and view count, plus `Skeleton` loading, `EmptyState`, and error alert), and `.pt-watch-layout` CSS grid/flex rules in `theme.css` so related cards sit beside the player on desktop (`>= 992px`) and below the player/details on mobile (`< 992px`).
