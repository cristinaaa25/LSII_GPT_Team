/**
 * @file LoginRateLimiterTest.java
 * @description Comprehensive JUnit 5 unit test suite validating the behavior of the LoginRateLimiter service component.
 * Covers lockout enforcement after maximum failed attempts, window sliding expiration, successful login resets,
 * independent tracking across multiple users/IPs, input normalization, opportunistic and scheduled cleanups,
 * thread safety under concurrent execution, and strict constructor configuration validation.
 */

package com.tecnocampus.LS2.protube_back.services;

import com.tecnocampus.LS2.protube_back.exception.TooManyLoginAttemptsException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatNoException;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Class LoginRateLimiterTest
 *
 * Verifies time-dependent rate-limiting logic, thread safety, and edge cases using a custom mutable clock.
 */
class LoginRateLimiterTest {

    /** Fixed start timestamp for deterministic test time evaluations. */
    private static final Instant TEST_BASE_START_INSTANT = Instant.parse("2026-12-01T10:00:00Z");

    /** Custom mutable clock instance allowing simulated time travel during unit tests. */
    private MutableClock testMutableClockInstance;

    /** Rate limiter service instance under test. */
    private LoginRateLimiter loginRateLimiterInstance;

    /**
     * Initializes the mutable clock and instantiates the LoginRateLimiter with standard test thresholds 
     * (max 5 attempts, 15-minute window) prior to each test execution.
     */
    @BeforeEach
    void setUpTestFixture() {
        testMutableClockInstance = new MutableClock(TEST_BASE_START_INSTANT);
        loginRateLimiterInstance = new LoginRateLimiter(5, 15, testMutableClockInstance);
    }

    /**
     * Verifies that exceeding the maximum 5 failed login attempts triggers a TooManyLoginAttemptsException 
     * with the correct 900-second retry-after duration and formatted message.
     */
    @Test
    void blocksAfterFiveFailuresWithinWindowAndReportsRetryAfter() {
        // Step 1: Simulate 5 failed login attempts
        for (int attemptCounter = 0; attemptCounter < 5; attemptCounter++) {
            loginRateLimiterInstance.checkAllowed("alice@example.com", "10.0.0.1");
            loginRateLimiterInstance.recordFailure("alice@example.com", "10.0.0.1");
        }

        // Step 2: Verify 6th attempt throws TooManyLoginAttemptsException with 900 seconds retry interval
        assertThatThrownBy(() -> loginRateLimiterInstance.checkAllowed("alice@example.com", "10.0.0.1"))
                .isInstanceOf(TooManyLoginAttemptsException.class)
                .satisfies(thrownException -> {
                    TooManyLoginAttemptsException rateLimitException = (TooManyLoginAttemptsException) thrownException;
                    assertThat(rateLimitException.getRetryAfterSeconds()).isEqualTo(900L);
                    assertThat(rateLimitException.getMessage()).contains("15 minutes");
                });
    }

    /**
     * Verifies that a successful login event completely resets the failure counter and purges tracked entries.
     */
    @Test
    void resetsCounterOnSuccessfulLogin() {
        // Accumulate 4 failures (below threshold)
        for (int attemptCounter = 0; attemptCounter < 4; attemptCounter++) {
            loginRateLimiterInstance.checkAllowed("alice@example.com", "10.0.0.1");
            loginRateLimiterInstance.recordFailure("alice@example.com", "10.0.0.1");
        }

        // Invoke reset (simulating successful login)
        loginRateLimiterInstance.reset("alice@example.com", "10.0.0.1");
        assertThat(loginRateLimiterInstance.trackedEntryCount()).isZero();

        // Accumulate another 5 failures after reset
        for (int attemptCounter = 0; attemptCounter < 5; attemptCounter++) {
            loginRateLimiterInstance.checkAllowed("alice@example.com", "10.0.0.1");
            loginRateLimiterInstance.recordFailure("alice@example.com", "10.0.0.1");
        }

        // Verify lockout is triggered again
        assertThatThrownBy(() -> loginRateLimiterInstance.checkAllowed("alice@example.com", "10.0.0.1"))
                .isInstanceOf(TooManyLoginAttemptsException.class);
    }

    /**
     * Verifies that rate-limiting lockout automatically expires once the 15-minute window elapses,
     * correctly reporting decreasing retry-after seconds as time advances.
     */
    @Test
    void unblocksWhenWindowExpiresUsingFixedClock() {
        // Accumulate 5 failures to trigger lockout
        for (int attemptCounter = 0; attemptCounter < 5; attemptCounter++) {
            loginRateLimiterInstance.recordFailure("alice@example.com", "10.0.0.1");
        }

        // Advance clock to 14m 59s 200ms; verify remaining retry after is 1 second
        testMutableClockInstance.advance(Duration.ofMinutes(14).plusSeconds(59).plusMillis(200));
        assertThatThrownBy(() -> loginRateLimiterInstance.checkAllowed("alice@example.com", "10.0.0.1"))
                .isInstanceOf(TooManyLoginAttemptsException.class)
                .satisfies(thrownException -> {
                    TooManyLoginAttemptsException rateLimitException = (TooManyLoginAttemptsException) thrownException;
                    assertThat(rateLimitException.getRetryAfterSeconds()).isEqualTo(1L);
                    assertThat(rateLimitException.getMessage()).contains("1 second");
                });

        // Advance clock to exactly 15 minutes; verify lockout expires and requests are allowed
        testMutableClockInstance.setInstant(TEST_BASE_START_INSTANT.plus(Duration.ofMinutes(15)));
        assertThatNoException().isThrownBy(() -> loginRateLimiterInstance.checkAllowed("alice@example.com", "10.0.0.1"));
        assertThat(loginRateLimiterInstance.trackedEntryCount()).isZero();
    }

    /**
     * Verifies that repeated blocked attempts during an active lockout do not extend the expiration window.
     */
    @Test
    void blockedAttemptDoesNotExtendWindow() {
        for (int attemptCounter = 0; attemptCounter < 5; attemptCounter++) {
            loginRateLimiterInstance.recordFailure("alice@example.com", "10.0.0.1");
        }

        // Advance 10 minutes; verify remaining retry time is 300 seconds (5 minutes remaining)
        testMutableClockInstance.advance(Duration.ofMinutes(10));
        assertThatThrownBy(() -> loginRateLimiterInstance.checkAllowed("alice@example.com", "10.0.0.1"))
                .isInstanceOf(TooManyLoginAttemptsException.class)
                .satisfies(thrownException -> assertThat(((TooManyLoginAttemptsException) thrownException).getRetryAfterSeconds()).isEqualTo(300L));

        // Advance remaining 5 minutes; verify lockout window completes and access is granted
        testMutableClockInstance.advance(Duration.ofMinutes(5));
        assertThatNoException().isThrownBy(() -> loginRateLimiterInstance.checkAllowed("alice@example.com", "10.0.0.1"));
    }

    /**
     * Verifies that rate-limiting buckets are isolated and tracked independently across different user identifiers 
     * and different client IP addresses.
     */
    @Test
    void tracksDifferentUsersAndDifferentIpsIndependently() {
        for (int attemptCounter = 0; attemptCounter < 5; attemptCounter++) {
            loginRateLimiterInstance.recordFailure("alice@example.com", "10.0.0.1");
        }

        // Alice on IP 10.0.0.1 is blocked
        assertThatThrownBy(() -> loginRateLimiterInstance.checkAllowed("alice@example.com", "10.0.0.1"))
                .isInstanceOf(TooManyLoginAttemptsException.class);

        // Bob on IP 10.0.0.1 is not blocked
        assertThatNoException().isThrownBy(() -> loginRateLimiterInstance.checkAllowed("bob@example.com", "10.0.0.1"));

        // Alice on IP 10.0.0.2 is not blocked
        assertThatNoException().isThrownBy(() -> loginRateLimiterInstance.checkAllowed("alice@example.com", "10.0.0.2"));
    }

    /**
     * Verifies that email/username identifiers and blank client IP strings are properly normalized 
     * (case-insensitive, trimmed whitespace, default 'unknown' IP).
     */
    @Test
    void normalizesIdentifierCaseAndWhitespaceAndBlankIp() {
        for (int attemptCounter = 0; attemptCounter < 5; attemptCounter++) {
            loginRateLimiterInstance.recordFailure("  Alice@Example.com ", "  ");
        }

        // Checking with lowercase identifier and null IP matches the normalized stored bucket
        assertThatThrownBy(() -> loginRateLimiterInstance.checkAllowed("alice@example.com", null))
                .isInstanceOf(TooManyLoginAttemptsException.class);
    }

    /**
     * Verifies that cleanup methods remove expired rate-limiting entries while preserving active unexpired entries.
     */
    @Test
    void cleansUpExpiredEntriesWithoutRemovingActiveOnes() {
        loginRateLimiterInstance.recordFailure("expired@example.com", "10.0.0.1");

        // Advance 10 minutes and record failure for a second active user
        testMutableClockInstance.advance(Duration.ofMinutes(10));
        loginRateLimiterInstance.recordFailure("active@example.com", "10.0.0.2");
        assertThat(loginRateLimiterInstance.trackedEntryCount()).isEqualTo(2);

        // Advance 6 more minutes (expired user window > 15m, active user window < 15m) and run cleanup
        testMutableClockInstance.advance(Duration.ofMinutes(6));
        loginRateLimiterInstance.cleanupExpiredEntries();

        // Expired entry removed, active entry retained
        assertThat(loginRateLimiterInstance.trackedEntryCount()).isEqualTo(1);
        assertThatNoException().isThrownBy(() -> loginRateLimiterInstance.checkAllowed("expired@example.com", "10.0.0.1"));

        // Verify active user still enforces rate limiting after reaching threshold
        for (int attemptCounter = 0; attemptCounter < 4; attemptCounter++) {
            loginRateLimiterInstance.recordFailure("active@example.com", "10.0.0.2");
        }
        assertThatThrownBy(() -> loginRateLimiterInstance.checkAllowed("active@example.com", "10.0.0.2"))
                .isInstanceOf(TooManyLoginAttemptsException.class);
    }

    /**
     * Verifies that opportunistic cleanup is triggered when checking allowed after a window has elapsed.
     */
    @Test
    void triggersOpportunisticCleanupAfterWindowElapses() {
        loginRateLimiterInstance.recordFailure("old@example.com", "10.0.0.1");
        assertThat(loginRateLimiterInstance.trackedEntryCount()).isEqualTo(1);

        // Advance past window duration and check a fresh user
        testMutableClockInstance.advance(Duration.ofMinutes(16));
        loginRateLimiterInstance.checkAllowed("fresh@example.com", "10.0.0.2");

        // Old expired entry should be opportunistically cleaned up
        assertThat(loginRateLimiterInstance.trackedEntryCount()).isZero();
    }

    /**
     * Verifies thread safety and correct concurrent failure accumulation using a multi-threaded executor service pool.
     */
    @Test
    void handlesConcurrentFailuresSafely() throws Exception {
        LoginRateLimiter concurrentRateLimiterInstance = new LoginRateLimiter(20, 15, testMutableClockInstance);
        ExecutorService threadExecutorPool = Executors.newFixedThreadPool(8);

        try {
            List<Callable<Void>> concurrentTasksList = new ArrayList<>();
            for (int taskIndex = 0; taskIndex < 20; taskIndex++) {
                concurrentTasksList.add(() -> {
                    concurrentRateLimiterInstance.recordFailure("concurrent@example.com", "10.0.0.9");
                    return null;
                });
            }

            List<Future<Void>> executionFuturesList = threadExecutorPool.invokeAll(concurrentTasksList);
            for (Future<Void> futureTaskResult : executionFuturesList) {
                futureTaskResult.get();
            }
        } finally {
            threadExecutorPool.shutdownNow();
        }

        // Verify that exactly 20 failures were safely recorded concurrently without race conditions
        assertThatThrownBy(() -> concurrentRateLimiterInstance.checkAllowed("concurrent@example.com", "10.0.0.9"))
                .isInstanceOf(TooManyLoginAttemptsException.class);
    }

    /**
     * Verifies constructor input validation rules (rejecting invalid maxAttempts or windowMinutes) 
     * and robust fallback handling when a null Clock is provided.
     */
    @Test
    void validatesConfigurationAndDefaultsNullClock() {
        // Assert invalid maxAttempts throws IllegalArgumentException
        assertThatThrownBy(() -> new LoginRateLimiter(0, 15, testMutableClockInstance))
                .isInstanceOf(IllegalArgumentException.class);

        // Assert invalid windowMinutes throws IllegalArgumentException
        assertThatThrownBy(() -> new LoginRateLimiter(5, 0, testMutableClockInstance))
                .isInstanceOf(IllegalArgumentException.class);

        // Assert null clock defaults safely to system UTC clock
        LoginRateLimiter defaultClockLimiterInstance = new LoginRateLimiter(1, 15, null);
        defaultClockLimiterInstance.recordFailure("u@example.com", "127.0.0.1");

        assertThatThrownBy(() -> defaultClockLimiterInstance.checkAllowed("u@example.com", "127.0.0.1"))
                .isInstanceOf(TooManyLoginAttemptsException.class);
    }

    /**
     * Private helper class implementing a mutable Clock for testing time-dependent rate-limiting behavior.
     */
    private static final class MutableClock extends Clock {
        private Instant currentClockInstant;

        private MutableClock(Instant initialInstant) {
            this.currentClockInstant = initialInstant;
        }

        void setInstant(Instant targetInstant) {
            this.currentClockInstant = targetInstant;
        }

        void advance(Duration timeDurationToAdd) {
            this.currentClockInstant = this.currentClockInstant.plus(timeDurationToAdd);
        }

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zoneId) {
            return this;
        }

        @Override
        public Instant instant() {
            return currentClockInstant;
        }
    }
}