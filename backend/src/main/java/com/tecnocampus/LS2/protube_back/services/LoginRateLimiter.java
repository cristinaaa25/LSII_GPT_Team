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
 * In-memory, thread-safe limiter for failed login attempts with two fixed windows:
 * <ul>
 *   <li>per account and client IP: {@code max-attempts} failures. The account is the user id when the account
 *       exists, so its username and its email share one counter; otherwise the normalized identifier.</li>
 *   <li>per client IP across all accounts: {@code ip-max-attempts} failures, so one IP cannot spray guesses over
 *       many usernames.</li>
 * </ul>
 * An attempt is reserved with {@link #acquire} <em>before</em> the password is checked, so concurrent wrong
 * guesses can never exceed the limits; {@link #recordSuccess} gives the reservation back. A blocked window is not
 * extended by further attempts.
 *
 * <p>State lives in memory per application instance: with several instances and no sticky sessions each one
 * enforces the limits on its own.
 */
@Service
public class LoginRateLimiter {

    /** A reserved attempt; pass it to {@link #recordSuccess} when the credentials were right. */
    public record Attempt(String account, String clientIp, Instant ipWindowStart) {
    }

    private record AccountKey(String account, String clientIp) {
    }

    private record AttemptWindow(int count, Instant start) {
        Instant expiresAt(Duration window) {
            return start.plus(window);
        }
    }

    private final int maxAttempts;
    private final int ipMaxAttempts;
    private final Duration window;
    private final Clock clock;

    private final ConcurrentHashMap<AccountKey, AttemptWindow> accountAttempts = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, AttemptWindow> ipAttempts = new ConcurrentHashMap<>();
    private final AtomicReference<Instant> lastCleanupAt = new AtomicReference<>();

    public LoginRateLimiter(
            @Value("${pro_tube.auth.login-rate-limit.max-attempts:5}") int maxAttempts,
            @Value("${pro_tube.auth.login-rate-limit.ip-max-attempts:50}") int ipMaxAttempts,
            @Value("${pro_tube.auth.login-rate-limit.window-minutes:15}") long windowMinutes,
            Clock clock) {
        if (maxAttempts < 1) {
            throw new IllegalArgumentException("maxAttempts must be at least 1");
        }
        if (ipMaxAttempts < 1) {
            throw new IllegalArgumentException("ipMaxAttempts must be at least 1");
        }
        if (windowMinutes < 1) {
            throw new IllegalArgumentException("windowMinutes must be at least 1");
        }
        this.maxAttempts = maxAttempts;
        this.ipMaxAttempts = ipMaxAttempts;
        this.window = Duration.ofMinutes(windowMinutes);
        this.clock = clock != null ? clock : Clock.systemUTC();
    }

    /** Rate-limit account for an existing user: shared by every identifier (username, email) of that user. */
    public static String accountKey(Long userId) {
        return "user:" + userId;
    }

    /** Rate-limit account for an identifier that matches no user. */
    public static String identifierKey(String identifier) {
        return "identifier:" + (identifier == null ? "" : identifier.trim().toLowerCase(Locale.ROOT));
    }

    /**
     * Reserves one attempt for {@code account} from {@code clientIp}. The attempt counts as failed unless
     * {@link #recordSuccess} is called with the returned value.
     *
     * @throws TooManyLoginAttemptsException if the account (from this IP) or the IP reached its limit
     */
    public Attempt acquire(String account, String clientIp) {
        Instant now = clock.instant();
        maybeCleanupExpired(now);

        String ip = normalizeIp(clientIp);
        AccountKey key = new AccountKey(account, ip);
        AttemptWindow accountWindow = reserve(accountAttempts, key, maxAttempts, now);
        AttemptWindow ipWindow;
        try {
            ipWindow = reserve(ipAttempts, ip, ipMaxAttempts, now);
        } catch (TooManyLoginAttemptsException e) {
            release(accountAttempts, key, accountWindow.start());
            throw e;
        }
        return new Attempt(account, ip, ipWindow.start());
    }

    /** The reserved attempt succeeded: resets the account counter and gives the IP slot back. */
    public void recordSuccess(Attempt attempt) {
        if (attempt == null) {
            return;
        }
        accountAttempts.remove(new AccountKey(attempt.account(), attempt.clientIp()));
        release(ipAttempts, attempt.clientIp(), attempt.ipWindowStart());
    }

    /** Removes expired windows so the maps do not grow without bound. */
    @Scheduled(fixedDelayString = "${pro_tube.auth.login-rate-limit.cleanup-interval-ms:900000}")
    public void cleanupExpiredEntries() {
        Instant now = clock.instant();
        if (now == null) {
            return;
        }
        removeExpired(accountAttempts, now);
        removeExpired(ipAttempts, now);
    }

    int trackedEntryCount() {
        return accountAttempts.size() + ipAttempts.size();
    }

    /**
     * Atomically counts one more attempt in {@code key}'s window, starting a new window when there is none or it
     * expired. Throwing inside {@code compute} leaves the mapping unchanged, so a blocked attempt is not counted.
     */
    private <K> AttemptWindow reserve(ConcurrentHashMap<K, AttemptWindow> map, K key, int limit, Instant now) {
        return map.compute(key, (k, current) -> {
            if (current == null || isExpired(current, now)) {
                return new AttemptWindow(1, now);
            }
            if (current.count() >= limit) {
                throw new TooManyLoginAttemptsException(retryAfterSeconds(current, now));
            }
            return new AttemptWindow(current.count() + 1, current.start());
        });
    }

    /** Gives back one reserved attempt, unless its window has already been replaced by a newer one. */
    private <K> void release(ConcurrentHashMap<K, AttemptWindow> map, K key, Instant windowStart) {
        map.computeIfPresent(key, (k, current) -> {
            if (!current.start().equals(windowStart)) {
                return current;
            }
            return current.count() <= 1 ? null : new AttemptWindow(current.count() - 1, current.start());
        });
    }

    private long retryAfterSeconds(AttemptWindow current, Instant now) {
        long remainingMillis = Duration.between(now, current.expiresAt(window)).toMillis();
        return Math.max(1L, (remainingMillis + 999L) / 1000L);
    }

    private void maybeCleanupExpired(Instant now) {
        Instant last = lastCleanupAt.get();
        if (last == null) {
            lastCleanupAt.compareAndSet(null, now);
            return;
        }
        if (!now.isBefore(last.plus(window)) && lastCleanupAt.compareAndSet(last, now)) {
            cleanupExpiredEntries();
        }
    }

    private <K> void removeExpired(ConcurrentHashMap<K, AttemptWindow> map, Instant now) {
        for (Map.Entry<K, AttemptWindow> entry : map.entrySet()) {
            if (isExpired(entry.getValue(), now)) {
                map.remove(entry.getKey(), entry.getValue());
            }
        }
    }

    private boolean isExpired(AttemptWindow state, Instant now) {
        return !now.isBefore(state.expiresAt(window));
    }

    private static String normalizeIp(String clientIp) {
        return clientIp == null || clientIp.isBlank() ? "unknown" : clientIp.trim();
    }
}
