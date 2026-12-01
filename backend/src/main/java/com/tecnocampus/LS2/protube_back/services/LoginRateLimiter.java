/**
 * @file LoginRateLimiter.java
 * @description In-memory, thread-safe security rate-limiting component designed to protect
 * authentication endpoints from brute-force and credential-stuffing attacks. Tracked by
 * a combination of normalized user identifiers (email/username) and remote client IP addresses.
 */

package com.tecnocampus.LS2.protube_back.services;

import com.tecnocampus.LS2.protube_back.exception.TooManyLoginAttemptsException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicReference;

/**
 * Class LoginRateLimiter
 *
 * Implements an in-memory thread-safe rate-limiting tracker using concurrent data structures.
 *
 * <p>Note: State is stored in memory per individual application server instance. In multi-instance
 * clustered deployments operating without sticky sessions or a centralized distributed cache (such as Redis),
 * rate limits are enforced independently by each separate backend node.
 */
@Service
public class LoginRateLimiter {

    /**
     * Immutable composite key record uniquely identifying a rate-limiting bucket
     * based on the target authentication identifier and the origin client IP address.
     */
    private record RateLimitKey(
            String identifier,
            String clientIp
    ) {
    }

    /**
     * Immutable state record tracking the failure count and the exact starting timestamp
     * of the current sliding/fixed rate-limit expiration window.
     */
    private record AttemptWindow(
            int failureCount,
            Instant windowStart
    ) {
        /**
         * Calculates the exact instant when the current attempt window expires.
         *
         * @param window The duration of the rate-limit window.
         * @return {@link Instant} The expiration timestamp.
         */
        Instant expiresAt(Duration window) {
            return windowStart.plus(window);
        }
    }

    /** Maximum number of allowed failed authentication attempts before triggering a lockout. */
    private final int maxAttempts;

    /** The time duration window during which failed attempts are accumulated. */
    private final Duration window;

    /** Clock reference used for time-based calculations, enabling robust unit testing. */
    private final Clock clock;

    /** Thread-safe concurrent map storing active rate-limiting state entries keyed by RateLimitKey. */
    private final ConcurrentHashMap<RateLimitKey, AttemptWindow> attempts = new ConcurrentHashMap<>();

    /** Atomic reference tracking the timestamp of the last executed background cleanup task. */
    private final AtomicReference<Instant> lastCleanupAt = new AtomicReference<>();

    /**
     * Constructs a new LoginRateLimiter instance configured via application properties or default fallbacks.
     *
     * @param maxAttempts   The maximum permitted failed attempts (defaults to 5).
     * @param windowMinutes The sliding window duration in minutes (defaults to 15).
     * @param clock         The application clock instance for time evaluation.
     * @throws IllegalArgumentException if maxAttempts or windowMinutes are less than 1.
     */
    public LoginRateLimiter(
            @Value("${pro_tube.auth.login-rate-limit.max-attempts:5}") int maxAttempts,
            @Value("${pro_tube.auth.login-rate-limit.window-minutes:15}") long windowMinutes,
            Clock clock) {

        // Validate configuration boundaries
        if (maxAttempts < 1) {
            throw new IllegalArgumentException("maxAttempts must be at least 1");
        }
        if (windowMinutes < 1) {
            throw new IllegalArgumentException("windowMinutes must be at least 1");
        }

        this.maxAttempts = maxAttempts;
        this.window = Duration.ofMinutes(windowMinutes);
        this.clock = clock != null ? clock : Clock.systemUTC();
    }

    /**
     * Checks whether an incoming login attempt is permitted for the specified identifier and client IP.
     * Evaluates active failure counts against the maximum threshold and verifies window expiration.
     *
     * @param identifier The normalized username or email address attempting authentication.
     * @param clientIp   The remote client IP address making the request.
     * @throws TooManyLoginAttemptsException if the client has exceeded the maximum allowed failed attempts.
     */
    public void checkAllowed(String identifier, String clientIp) {
        Instant currentInstantTimestamp = currentInstant();

        // Trigger lazy cleanup of expired entries if necessary
        maybeCleanupExpired(currentInstantTimestamp);

        RateLimitKey compositeKey = keyFor(identifier, clientIp);

        // Retrieve and purge expired entries concurrently if present
        AttemptWindow activeAttemptState = attempts.computeIfPresent(compositeKey, (ignoredKey, existingState) ->
                isExpired(existingState, currentInstantTimestamp) ? null : existingState
        );

        // If failure count meets or exceeds threshold, calculate retry delay and throw exception
        if (activeAttemptState != null && activeAttemptState.failureCount() >= maxAttempts) {
            long remainingMillis = Duration.between(currentInstantTimestamp, activeAttemptState.expiresAt(window)).toMillis();
            long retryAfterSecondsCalculated = Math.max(1L, (remainingMillis + 999L) / 1000L);

            throw new TooManyLoginAttemptsException(retryAfterSecondsCalculated);
        }
    }

    /**
     * Records a failed authentication attempt for the given identifier and client IP.
     * Expired tracking windows are reset with a fresh window starting at the current instant;
     * active locked windows retain their original windowStart so repeated requests do not extend the lockout duration.
     *
     * @param identifier The username or email associated with the failed login.
     * @param clientIp   The remote client IP address.
     */
    public void recordFailure(String identifier, String clientIp) {
        Instant currentInstantTimestamp = currentInstant();

        // Trigger lazy cleanup check
        maybeCleanupExpired(currentInstantTimestamp);

        RateLimitKey compositeKey = keyFor(identifier, clientIp);

        // Atomically update or insert failure state
        attempts.compute(compositeKey, (ignoredKey, existingState) -> {
            if (existingState == null || isExpired(existingState, currentInstantTimestamp)) {
                // Initialize a new tracking window starting now with 1 failure
                return new AttemptWindow(1, currentInstantTimestamp);
            }
            // Increment failure count while preserving the original window start time
            return new AttemptWindow(existingState.failureCount() + 1, existingState.windowStart());
        });
    }

    /**
     * Resets and clears the failure counter and lockout state following a successful authentication event.
     *
     * @param identifier The successfully authenticated user's username or email.
     * @param clientIp   The remote client IP address.
     */
    public void reset(String identifier, String clientIp) {
        attempts.remove(keyFor(identifier, clientIp));
    }

    /**
     * Scheduled background maintenance task that scans and removes all expired rate-limit entries
     * to prevent memory leaks in the concurrent hash map.
     */
    @Scheduled(fixedDelayString = "${pro_tube.auth.login-rate-limit.cleanup-interval-ms:900000}")
    public void cleanupExpiredEntries() {
        Instant currentInstantTimestamp = currentInstant();
        if (currentInstantTimestamp == null) {
            return;
        }

        // Iterate through entries and safely remove expired tracking windows
        for (Map.Entry<RateLimitKey, AttemptWindow> mapEntry : attempts.entrySet()) {
            AttemptWindow stateValue = mapEntry.getValue();
            if (isExpired(stateValue, currentInstantTimestamp)) {
                attempts.remove(mapEntry.getKey(), stateValue);
            }
        }
    }

    /**
     * Retrieves the total count of currently tracked rate-limiting entries in memory.
     * Useful for diagnostics, monitoring, and unit test assertions.
     *
     * @return {int} The number of active tracking keys.
     */
    int trackedEntryCount() {
        return attempts.size();
    }

    /**
     * Conditionally triggers cleanup based on elapsed time since the last cleanup execution.
     *
     * @param currentInstantTimestamp The current evaluation timestamp.
     */
    private void maybeCleanupExpired(Instant currentInstantTimestamp) {
        Instant lastCleanupTimestamp = lastCleanupAt.get();

        if (lastCleanupTimestamp == null) {
            lastCleanupAt.compareAndSet(null, currentInstantTimestamp);
            return;
        }

        if (!currentInstantTimestamp.isBefore(lastCleanupTimestamp.plus(window))
                && lastCleanupAt.compareAndSet(lastCleanupTimestamp, currentInstantTimestamp)) {
            cleanupExpiredEntries();
        }
    }

    /**
     * Evaluates whether a given attempt window has surpassed its expiration threshold.
     *
     * @param state     The attempt window record to check.
     * @param now       The current time instant.
     * @return {boolean} True if expired, false otherwise.
     */
    private boolean isExpired(AttemptWindow state, Instant now) {
        return !now.isBefore(state.expiresAt(window));
    }

    /**
     * Retrieves the current time instant from the configured clock bean.
     *
     * @return {Instant} The current instant.
     */
    private Instant currentInstant() {
        return clock.instant();
    }

    /**
     * Normalizes and generates a composite RateLimitKey from raw identifier and client IP strings.
     *
     * @param identifier The raw email or username string.
     * @param clientIp   The raw remote IP address string.
     * @return {@link RateLimitKey} The normalized composite key.
     */
    private static RateLimitKey keyFor(String identifier, String clientIp) {
        String normalizedIdentifierString = identifier == null ? "" : identifier.trim().toLowerCase(Locale.ROOT);
        String normalizedClientIpString = (clientIp == null || clientIp.isBlank()) ? "unknown" : clientIp.trim();

        return new RateLimitKey(normalizedIdentifierString, normalizedClientIpString);
    }
}