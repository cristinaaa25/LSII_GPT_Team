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
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatNoException;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class LoginRateLimiterTest {

    private static final Instant START = Instant.parse("2026-12-01T10:00:00Z");
    private static final String ALICE = LoginRateLimiter.accountKey(1L);
    private static final String BOB = LoginRateLimiter.accountKey(2L);
    private static final String IP = "10.0.0.1";

    private MutableClock clock;
    private LoginRateLimiter limiter;

    @BeforeEach
    void setUp() {
        clock = new MutableClock(START);
        limiter = new LoginRateLimiter(5, 50, 15, clock);
    }

    private void fail(LoginRateLimiter target, String account, String ip, int times) {
        for (int i = 0; i < times; i++) {
            target.acquire(account, ip);
        }
    }

    @Test
    void blocksAfterFiveFailuresWithinWindowAndReportsRetryAfter() {
        fail(limiter, ALICE, IP, 5);

        assertThatThrownBy(() -> limiter.acquire(ALICE, IP))
                .isInstanceOf(TooManyLoginAttemptsException.class)
                .satisfies(e -> {
                    TooManyLoginAttemptsException ex = (TooManyLoginAttemptsException) e;
                    assertThat(ex.getRetryAfterSeconds()).isEqualTo(900L);
                    assertThat(ex.getMessage()).contains("15 minutes");
                });
    }

    @Test
    void successResetsTheAccountCounter() {
        fail(limiter, ALICE, IP, 4);

        limiter.recordSuccess(limiter.acquire(ALICE, IP));
        assertThat(limiter.trackedEntryCount()).isEqualTo(1); // only the IP window (4 failures) remains

        fail(limiter, ALICE, IP, 5);
        assertThatThrownBy(() -> limiter.acquire(ALICE, IP)).isInstanceOf(TooManyLoginAttemptsException.class);
    }

    @Test
    void recordSuccessIgnoresNull() {
        assertThatNoException().isThrownBy(() -> limiter.recordSuccess(null));
    }

    @Test
    void unblocksWhenWindowExpiresUsingFixedClock() {
        fail(limiter, ALICE, IP, 5);

        clock.advance(Duration.ofMinutes(14).plusSeconds(59).plusMillis(200));
        assertThatThrownBy(() -> limiter.acquire(ALICE, IP))
                .isInstanceOf(TooManyLoginAttemptsException.class)
                .satisfies(e -> {
                    TooManyLoginAttemptsException ex = (TooManyLoginAttemptsException) e;
                    assertThat(ex.getRetryAfterSeconds()).isEqualTo(1L);
                    assertThat(ex.getMessage()).contains("1 second");
                });

        clock.setInstant(START.plus(Duration.ofMinutes(15)));
        assertThatNoException().isThrownBy(() -> limiter.recordSuccess(limiter.acquire(ALICE, IP)));
    }

    @Test
    void blockedAttemptDoesNotExtendWindow() {
        fail(limiter, ALICE, IP, 5);

        clock.advance(Duration.ofMinutes(10));
        assertThatThrownBy(() -> limiter.acquire(ALICE, IP))
                .isInstanceOf(TooManyLoginAttemptsException.class)
                .satisfies(e -> assertThat(((TooManyLoginAttemptsException) e).getRetryAfterSeconds())
                        .isEqualTo(300L));

        clock.advance(Duration.ofMinutes(5));
        assertThatNoException().isThrownBy(() -> limiter.acquire(ALICE, IP));
    }

    @Test
    void tracksDifferentAccountsAndDifferentIpsIndependently() {
        fail(limiter, ALICE, IP, 5);

        assertThatThrownBy(() -> limiter.acquire(ALICE, IP)).isInstanceOf(TooManyLoginAttemptsException.class);
        assertThatNoException().isThrownBy(() -> limiter.acquire(BOB, IP));
        assertThatNoException().isThrownBy(() -> limiter.acquire(ALICE, "10.0.0.2"));
    }

    @Test
    void identifierKeyIsNormalizedAndBlankIpIsUnknown() {
        assertThat(LoginRateLimiter.identifierKey("  Ghost@Example.com ")).isEqualTo("identifier:ghost@example.com");
        assertThat(LoginRateLimiter.identifierKey(null)).isEqualTo("identifier:");
        assertThat(LoginRateLimiter.accountKey(7L)).isEqualTo("user:7");
        assertThat(LoginRateLimiter.accountKey(7L)).isNotEqualTo(LoginRateLimiter.identifierKey("user:7"));

        fail(limiter, LoginRateLimiter.identifierKey("  Ghost@Example.com "), "  ", 5);
        assertThatThrownBy(() -> limiter.acquire(LoginRateLimiter.identifierKey("ghost@example.com"), null))
                .isInstanceOf(TooManyLoginAttemptsException.class);
    }

    @Test
    void blocksAnIpThatSpraysManyAccounts() {
        LoginRateLimiter small = new LoginRateLimiter(5, 10, 15, clock);
        for (int i = 0; i < 10; i++) {
            small.acquire(LoginRateLimiter.identifierKey("user" + i), IP);
        }

        // Fresh accounts from the same IP are now blocked for the rest of the IP window...
        assertThatThrownBy(() -> small.acquire(LoginRateLimiter.identifierKey("user-new"), IP))
                .isInstanceOf(TooManyLoginAttemptsException.class)
                .satisfies(e -> assertThat(((TooManyLoginAttemptsException) e).getRetryAfterSeconds())
                        .isEqualTo(900L));
        // ...without counting that blocked attempt against the account
        assertThatNoException().isThrownBy(() -> small.acquire(LoginRateLimiter.identifierKey("user-new"), "10.0.0.2"));
        // Other IPs are not affected
        assertThatNoException().isThrownBy(() -> small.acquire(ALICE, "10.0.0.3"));

        clock.advance(Duration.ofMinutes(15));
        assertThatNoException().isThrownBy(() -> small.acquire(LoginRateLimiter.identifierKey("user-new"), IP));
    }

    @Test
    void blockedByIpReleasesTheAccountReservation() {
        LoginRateLimiter small = new LoginRateLimiter(2, 1, 15, clock);
        small.acquire(BOB, IP);

        // Alice is blocked by the IP limit three times; her own counter must stay untouched
        for (int i = 0; i < 3; i++) {
            assertThatThrownBy(() -> small.acquire(ALICE, IP)).isInstanceOf(TooManyLoginAttemptsException.class);
        }
        assertThatNoException().isThrownBy(() -> small.acquire(ALICE, "10.0.0.2"));
        assertThatNoException().isThrownBy(() -> small.acquire(ALICE, "10.0.0.3"));
        assertThat(small.trackedEntryCount()).isEqualTo(6); // Bob+IP, Alice on .2 and .3, three IP windows
    }

    @Test
    void successfulLoginsGiveTheirIpSlotBack() {
        LoginRateLimiter small = new LoginRateLimiter(5, 3, 15, clock);
        for (int i = 0; i < 10; i++) {
            small.recordSuccess(small.acquire(LoginRateLimiter.accountKey((long) i), IP));
        }
        assertThat(small.trackedEntryCount()).isZero();

        // Releasing a slot of an IP window that already expired and restarted does not touch the new window
        LoginRateLimiter.Attempt old = small.acquire(ALICE, IP);
        clock.advance(Duration.ofMinutes(15));
        small.acquire(BOB, IP);
        small.acquire(BOB, IP);
        small.recordSuccess(old);
        small.acquire(BOB, IP);
        assertThatThrownBy(() -> small.acquire(BOB, IP)).isInstanceOf(TooManyLoginAttemptsException.class);
    }

    @Test
    void cleansUpExpiredEntriesWithoutRemovingActiveOnes() {
        limiter.acquire(ALICE, IP);
        clock.advance(Duration.ofMinutes(10));
        limiter.acquire(BOB, "10.0.0.2");
        assertThat(limiter.trackedEntryCount()).isEqualTo(4);

        clock.advance(Duration.ofMinutes(6));
        limiter.cleanupExpiredEntries();

        assertThat(limiter.trackedEntryCount()).isEqualTo(2);
        fail(limiter, BOB, "10.0.0.2", 4);
        assertThatThrownBy(() -> limiter.acquire(BOB, "10.0.0.2")).isInstanceOf(TooManyLoginAttemptsException.class);
    }

    @Test
    void triggersOpportunisticCleanupAfterWindowElapses() {
        limiter.acquire(ALICE, IP);
        assertThat(limiter.trackedEntryCount()).isEqualTo(2);

        clock.advance(Duration.ofMinutes(16));
        limiter.recordSuccess(limiter.acquire(BOB, "10.0.0.2"));

        assertThat(limiter.trackedEntryCount()).isZero();
    }

    @Test
    void concurrentAttemptsNeverExceedMaxAttempts() throws Exception {
        int threads = 40;
        ExecutorService pool = Executors.newFixedThreadPool(threads);
        CountDownLatch start = new CountDownLatch(1);
        AtomicInteger allowed = new AtomicInteger();
        AtomicInteger blocked = new AtomicInteger();
        try {
            List<Future<?>> futures = new ArrayList<>();
            for (int i = 0; i < threads; i++) {
                futures.add(pool.submit(() -> {
                    start.await();
                    try {
                        limiter.acquire(ALICE, IP);
                        allowed.incrementAndGet();
                    } catch (TooManyLoginAttemptsException e) {
                        blocked.incrementAndGet();
                    }
                    return null;
                }));
            }
            start.countDown();
            for (Future<?> future : futures) {
                future.get(10, TimeUnit.SECONDS);
            }
        } finally {
            pool.shutdownNow();
        }

        assertThat(allowed.get()).isEqualTo(5);
        assertThat(blocked.get()).isEqualTo(threads - 5);
    }

    @Test
    void validatesConfigurationAndDefaultsNullClock() {
        assertThatThrownBy(() -> new LoginRateLimiter(0, 50, 15, clock)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new LoginRateLimiter(5, 0, 15, clock)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new LoginRateLimiter(5, 50, 0, clock)).isInstanceOf(IllegalArgumentException.class);

        LoginRateLimiter defaultClock = new LoginRateLimiter(1, 50, 15, null);
        defaultClock.acquire("u", "127.0.0.1");
        assertThatThrownBy(() -> defaultClock.acquire("u", "127.0.0.1"))
                .isInstanceOf(TooManyLoginAttemptsException.class);
    }

    private static final class MutableClock extends Clock {
        private Instant now;

        private MutableClock(Instant now) {
            this.now = now;
        }

        void setInstant(Instant instant) {
            this.now = instant;
        }

        void advance(Duration duration) {
            this.now = this.now.plus(duration);
        }

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return now;
        }
    }
}
