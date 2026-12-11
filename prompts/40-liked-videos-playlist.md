# Liked videos playlist

**Approved on:** 2026-12-10 (PR #53)
**Approved by:** merged by cristinaaa25 in PR #53
**Used for:** adding a system playlist whose contents are derived from another feature's state (likes), read-only
from the playlist side, without duplicating data.

## Prompt

```text
Work on a new branch task/<ticket>-liked-videos from origin/develop. Small commits, English everywhere.

Goal: a YouTube-style "Liked videos" playlist for every logged-in user. Its contents are exactly the videos the
user has liked: liking a video adds it, removing the like removes it. Nothing else can add or remove videos.

Design (required):
1. Single source of truth: the list is a VIEW over video_likes. Do NOT create a playlists row for it and do NOT
   copy likes into playlist_videos (no sync code, no migration needed). Order: newest like first
   (video_likes.created_at DESC, then video id DESC).
2. Backend:
   - GET /api/users/me/liked-videos?page=&size= -> PageDto<PlaylistVideoDto> (addedAt = liked time). Same page/size
     validation and defaults as the other paged endpoints. 401 if anonymous. One query for the page + one count
     (no N+1); add the repository query on VideoLikeRepository with a JOIN FETCH or a DTO projection.
   - GET /api/users/me/playlists or GET /api/users/me/liked-videos/summary: provide a summary of the liked list so
     the front can show it next to "Watch later" (video count + thumbnail of the most recent like) without
     exposing it as a normal PlaylistSummaryDto that the save dropdown could use.
   - Reserve the name: creating or renaming a user playlist to "Liked videos" (case-insensitive, trimmed) -> 400,
     same as "Watch later".
   - Removing from the list = DELETE /api/videos/{id}/like (reuse, no new remove endpoint), so like_count stays
     consistent.
   - Tests (H2, @ActiveProfiles("test")): empty list, order by like time, pagination, only the current user's
     likes, like -> appears, unlike -> disappears, deleted video disappears (cascade), 401, reserved name 400 on
     create and rename, number of queries for a page is constant.
3. Frontend:
   - /playlists: show "Liked videos" as a fixed card right after "Watch later" (thumb-up icon, lock/system badge,
     count, no rename/delete actions). Link to /playlists/liked (declare this route BEFORE /playlists/:id, and
     make sure /playlists/liked also works as an SPA route served by the backend IndexController).
   - Liked videos page: reuse PlaylistDetailPage layout or extract the shared parts (title, count, video list with
     "Load more"); no rename/delete; each row has "Remove from Liked videos" that calls unlikeVideo, removes the
     row optimistically and restores it with a toast if the request fails. Empty state: "Videos you like will
     appear here" with a link to the catalog.
   - SaveToPlaylistDropdown must NOT list "Liked videos" (add a test that proves it).
   - VideoDetailPage: after like/unlike, invalidate/refresh whatever liked-list data is cached, so going to the
     list shows the change without a reload.
   - Header / mobile menu: add a "Liked videos" entry next to Playlists/History for logged-in users.
   - i18n: every new string in locales en/es/ca ("Liked videos" / "Vídeos que me gustan" / "Vídeos que m'agraden").
   - Dark mode and keyboard accessible (reuse existing tokens, Icon, EmptyState, Skeleton, ToastProvider).
   - Tests (Jest + RTL): card shown with count, page lists videos, remove calls unlike and updates the list,
     failure restores the row, empty state, not in the save dropdown, route /playlists/liked does not hit
     GET /api/playlists/liked.
4. E2E (Playwright, e2e/): log in, like the seed video, open Liked videos -> it is there; remove it -> list empty
   and the video page shows it as not liked. Do not depend on the number of seed videos; scope <video> to the
   "Video player" region.
5. Extra (only if small and clean): "Play all" button on the liked page that opens the newest liked video.
```

## Notes

- Tool/model: Antigravity (Gemini 4 Hydrogen).
- Summary endpoint decision: chose a separate `GET /api/users/me/liked-videos/summary` returning
  `LikedVideosSummaryDto(videoCount, thumbnail)` rather than wrapping `GET /api/users/me/playlists` in an object,
  preserving the existing array contract for `SaveToPlaylistDropdown` and existing consumers while guaranteeing
  "Liked videos" never appears as a `PlaylistSummaryDto`.
- Extracted `PlaylistVideoGrid` to share the 4-column card grid, timestamp, remove button, and pagination UI between
  `PlaylistDetailPage` and `LikedVideosPage`.
- Added lightweight event invalidation (`subscribeLikedVideosChanged` / `invalidateLikedVideos`) triggered from
  `VideoDetailPage` after like/unlike so mounted views and summaries stay fresh without a full page reload.
