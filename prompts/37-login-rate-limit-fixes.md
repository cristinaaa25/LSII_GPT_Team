# Login rate limit fixes

**Approved on:** 2026-12-02 (PR #50)
**Approved by:** team review in PR #50 (approved by cristinaaa25)
**Used for:** hardening an in-memory login rate limiter after review: per-account keys, a per-IP limit, atomic
reservation of attempts, and blocking the login form during the 429 countdown.

## Prompt

```
Fix the review findings of the login rate limiter (<LoginRateLimiter>, <AuthService>.login, <LoginPage>).
1. Bypass: the key is the raw typed identifier, so a user locked out by username can still log in with their email
   (and vice versa), and a successful email login does not reset the username counter. Resolve the account first;
   key by user id when it exists, by the normalized identifier when it does not.
   Regression test: 5 failures by username -> email login also 429; a success resets the account counter.
2. Add a coarse per-IP limit across all identifiers (configurable, e.g. 50 failures / 15 min) so spraying many
   usernames from one IP is throttled. Keep per-account limits independent across users. Tests.
3. Make check + record atomic: concurrent wrong-password requests must not exceed maxAttempts. Reserve the attempt
   in ConcurrentHashMap.compute() before verifying the password and give it back on success. Concurrency test.
4. Frontend: disable the submit button while the 429 countdown runs (Enter must not bypass it either). Test.
5. Revert gratuitous variable renames in <files> back to short names; no behaviour change.
Update the developer docs if config keys change.
```

## Notes

- Tool/model: Claude Code (Claude Opus 5.5).
- API: `acquire(account, clientIp)` returns an `Attempt` (counted as a failure unless `recordSuccess(attempt)` is
  called); `accountKey(userId)` / `identifierKey(identifier)` build the account key. It replaces
  `checkAllowed` / `recordFailure` / `reset`.
- New key `pro_tube.auth.login-rate-limit.ip-max-attempts` (default 50), sharing `window-minutes`. A success
  gives its own IP slot back but does not reset the IP counter, so one valid account cannot clear a spray.
- When the IP limit rejects an attempt, the account slot reserved just before is released, so it is not counted
  against the account.
- The user is now looked up before the limiter is checked (needed to know the account), so a blocked request still
  costs one user query, but never a password check.
- Integration tests use a random client IP per test because the limiter bean is shared by the Spring context.
