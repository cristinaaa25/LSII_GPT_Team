# Minor fixes batch

**Approved on:** 2026-12-02 (PR #51)
**Approved by:** team review in PR #51 (approved by cristinaaa25)
**Used for:** a batch of small, independent review fixes (one commit per item): idempotent inserts under
concurrency, case-insensitive uniqueness, locale-aware number formatting, re-translating stored errors,
offset pagination after deletes, post-login redirect, dead code, and translating fixed labels for display.

## Prompt

```
Fix these items, one small commit per item (skip and explain any that turns out to be wrong or not worth it):
1. Concurrent first GET of <resource> can return 409 (both requests create the default <entity>); concurrent adds
   of the same <child> can also return 409. Make both idempotent (insert-if-absent, portable on PostgreSQL and H2
   in PostgreSQL mode): never 409/500 for these races. Tests with real concurrent requests.
2. <Entity> names must be unique per owner case-insensitively: service check + portable DB constraint (next free
   Flyway version). Tests.
3. Compact view-count formatting is wrong in <locale> (e.g. "9139,8 M"): fix the formatter, test en/es/ca.
4. Error messages already shown are not re-translated when the language changes (the translated string is kept
   in state): keep the key/params or the raw error and translate at render. Tests.
5. "Load more" with offset pagination skips an item after deleting one: adjust the offset after deletes. Tests.
6. <OAuth provider> login does not return the user to the page they were on: remember the target route before
   redirecting and navigate there after the callback (same-origin relative paths only). Tests.
7. Remove dead code (<known unused functions/constructors>) and list anything else clearly unused.
8. Replace the placeholder PR number in <prompt file> with the real one from git log.
Then: fixed/known labels (<categories, filter chips...>) must be translated when the language changes, with a
fallback to the stored text for user-defined values; stored/sent values stay unchanged and search/filter keep
using them.
```

## Notes

- Tool/model: Claude Code (Claude Opus 5.5).
- Item 1: `INSERT ... ON CONFLICT DO NOTHING` (native query) instead of catching the unique violation, because a
  failed INSERT aborts the whole PostgreSQL transaction and the re-read would fail. Concurrency tests run without
  a test transaction and fail on the previous code.
- Item 2: H2 has no index on `LOWER(name)`, so V10 adds a `name_key` column (lower-case name, set by the entity)
  with a UNIQUE constraint. Existing case-only duplicates keep their names and get a distinct key.
- Item 3: CLDR has no compact pattern for 10^9..10^10 in es/ca; that range uses CLDR's own 10^10 suffixes.
- Item 4: `src/i18n/messages.ts` (`msg`, `errorMsg`, `renderMessage`): state keeps untranslated messages; plain
  objects (not functions) so `useState` setters stay stable and are never taken as updaters.
- Item 5: frontend-only fix (re-read the shifted page(s) before the next one); keyset pagination would need a
  backend change.
- Item 6: frontend-only (sessionStorage + strict same-origin path validation); the backend redirect is unchanged,
  so no user-controlled value reaches it.
- Item 9: Bootstrap styles `.dropdown-item:focus` / `:active` and a mouse press focuses the item. Fixed in
  theme.css with `:focus-visible` and `:not(:hover)` guards.
- Task E: only known categories are translated (YouTube categories from tooling/videoGrabber and the upload
  list, `categories.<slug>`); user categories and all tags stay as stored. See `src/i18n/labels.ts`.
- Items 9, 7 (frontend part) and E were done by Claude Code subagents in separate git worktrees and
  cherry-picked onto the branch.
