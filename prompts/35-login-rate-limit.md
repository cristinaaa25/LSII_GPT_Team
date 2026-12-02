# Login rate limiting

**Approved on:** 2026-12-01 (PR #49)
**Approved by:** team review in PR #49
**Used for:** protecting `POST /api/auth/login` against password guessing with an in-memory rate limiter, 429 `Retry-After` responses, and frontend countdown display (ticket 32, phase 4).

## Prompt

```
Protect POST /api/auth/login against password guessing.
1. After 5 failed attempts for the same username/email and client IP within 15 minutes, answer 429 with a
   Retry-After header and a clear message until the window ends. A successful login resets the counter.
2. In-memory store (no new infrastructure), thread-safe, with an injectable Clock and cleanup of old entries;
   limits configurable in application.properties. Document that it is per instance.
3. Frontend: LoginPage shows the 429 message with the remaining time.
Tests: 5 failures then 429, reset on success, window expiry with a fixed Clock, different users/IPs independent.
```

## Notes

- Tool/model: Antigravity (Gemini).
- `LoginRateLimiter` (`backend/.../services/LoginRateLimiter.java`): thread-safe `ConcurrentHashMap` keyed by `(normalized identifier, client IP)` using an injectable `Clock` (from `ClockConfig`), configurable via `pro_tube.auth.login-rate-limit.max-attempts` (default `5`) and `pro_tube.auth.login-rate-limit.window-minutes` (default `15`) in `application.properties`, with both opportunistic and `@Scheduled` cleanup of expired entries. Documented as per-instance in Javadoc, `application.properties`, and `DEVELOPMENT.md`.
- `TooManyLoginAttemptsException` + `ApiExceptionHandler`: returns HTTP `429 Too Many Requests` with `ProblemDetail` and `Retry-After` header (in seconds). `SecurityConfig` exposes `Retry-After` in CORS headers.
- `LoginPage.tsx` + `src/i18n/errors.ts` + `src/locales/{en,es,ca}.json`: reads `Retry-After` and shows a localized 429 alert with a live countdown in `en`, `es`, and `ca` (falling back to `errors.http.429` if the header is missing).
- Tests added/updated: `LoginRateLimiterTest`, `LoginRateLimitIntegrationTest`, `AuthServiceTest`, `AuthControllerTest`, `ApiExceptionHandlerTest`, `LoginPage.test.tsx`, `errors.test.ts`.
- Follow-up fixes (account key shared by username and email, per-IP limit, atomic reservation): see `prompts/37-login-rate-limit-fixes.md`.
