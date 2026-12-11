# History and views fixes

**Approved on:** 2026-12-02 (PR #50)
**Approved by:** team review in PR #50 (approved by cristinaaa25)
**Used for:** fixing review findings in watch history (hide views instead of detaching the viewer) and making
entities with an assigned id insert instead of merge (`Persistable`), with regression tests.

## Prompt

```
Fix two review findings.
1. Clearing watch history sets viewer = null on video_views, so those views become anonymous in analytics and the
   per-user view dedupe window resets. Add a Flyway migration (next free V number) with
   hidden_from_history BOOLEAN NOT NULL DEFAULT FALSE on video_views. Clearing history sets the flag instead of
   nulling the viewer; history queries (and their count query) filter on it; analytics and dedupe keep using
   viewer. Portable SQL (H2 PostgreSQL mode + PostgreSQL).
   Tests: analytics still count cleared views as authenticated, the dedupe still applies after clearing, views
   recorded after clearing show up again, other users are untouched.
2. <Entity> has an assigned (composite) id and does not implement Persistable, so save() calls merge(): a
   concurrent duplicate is SELECTed and "updated" instead of failing on the primary key. Implement
   Persistable<<IdClass>> with a @Transient isNew flag cleared in @PostPersist/@PostLoad.
   Regression test in <Entity>RepositoryTest: persist one, clear the persistence context, saveAndFlush a duplicate
   with managed associations -> DataIntegrityViolationException.
```

## Notes

- Tool/model: Claude Code (Claude Opus 5.5).
- Migration `V9__video_views_hidden_from_history.sql`; `VideoViewRepository.hideHistoryByViewerId` replaces
  `clearViewerByViewerId` and only updates rows that are still visible. Replaces the "`viewer = null`" clearing
  described in `prompts/27-history.md`.
- Known behaviour: rewatching a video within the dedupe window right after clearing does not record a new view,
  so it does not reappear in history until a view outside the window is recorded.
- `VideoLike` implements `Persistable<VideoLikeId>`. Fixes the flaky
  `VideoLikeIntegrationTest.concurrentDuplicateLikesNeverReturn500` (a concurrent like could be counted twice).
- The duplicate-like test must load user and video again after `clear()`: passing detached ones fails earlier with
  "detached entity passed to persist" instead of the primary key violation.
