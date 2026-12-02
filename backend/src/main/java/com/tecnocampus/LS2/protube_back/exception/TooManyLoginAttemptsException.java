/**
 * @file TooManyLoginAttemptsException.java
 * @description Custom runtime exception thrown when a client or user exceeds the maximum
 * allowed number of failed authentication attempts within a configured rate-limit time window.
 * Encapsulates calculation logic for handling retry-after duration intervals in seconds or minutes.
 */

package com.tecnocampus.LS2.protube_back.exception;

/**
 * Class TooManyLoginAttemptsException
 *
 * Represents a security rate-limiting exception triggered during authentication failures.
 * Extends {@link RuntimeException} to allow unchecked propagation through the service 
 * and controller layers, carrying metadata regarding how long the client must wait before retrying.
 */
public class TooManyLoginAttemptsException extends RuntimeException {

    /** Default serial version unique identifier for object serialization compliance. */
    private static final long serialVersionUID = 1L;

    /**
     * The minimum duration in seconds that the client must wait 
     * before submitting a new login request. 
     */
    private final long retryAfterSeconds;

    /**
     * Constructs a new TooManyLoginAttemptsException instance with a computed 
     * retry delay interval.
     *
     * @param retryAfterSeconds The raw number of seconds the client must wait before retrying authentication.
     */
    public TooManyLoginAttemptsException(long retryAfterSeconds) {
        super(formatMessage(retryAfterSeconds));
        this.retryAfterSeconds = Math.max(1L, retryAfterSeconds);
    }

    /**
     * Retrieves the remaining retry-after duration in seconds.
     * Useful for setting HTTP response headers such as 'Retry-After'.
     *
     * @return {long} The number of seconds the client must wait.
     */
    public long getRetryAfterSeconds() {
        return retryAfterSeconds;
    }

    /**
     * Formats a clear, human-readable error message dynamically based on the scale 
     * of the retry interval (converting large second values into rounded minutes).
     *
     * @param retryAfterSeconds The raw retry-after seconds value.
     * @return {String} A formatted message indicating the exact wait time.
     */
    private static String formatMessage(long retryAfterSeconds) {
        long seconds = Math.max(1L, retryAfterSeconds);

        // If the duration is 60 seconds or greater, format the message in minutes
        if (seconds >= 60) {
            long minutes = (seconds + 59) / 60;
            return "Too many failed login attempts. Please try again in "
                    + minutes + (minutes == 1 ? " minute." : " minutes.");
        }

        // Otherwise, format the message using seconds
        return "Too many failed login attempts. Please try again in "
                + seconds + (seconds == 1 ? " second." : " seconds.");
    }
}