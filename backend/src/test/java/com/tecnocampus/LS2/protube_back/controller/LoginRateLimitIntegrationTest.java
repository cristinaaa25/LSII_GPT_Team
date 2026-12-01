/**
 * @file LoginRateLimitIntegrationTest.java
 * @description Comprehensive Spring Boot integration test suite validating authentication rate-limiting
 * behavior, HTTP 429 Too Many Requests status codes, Retry-After headers, independent tracking
 * across different user/IP combinations, and automatic counter resetting upon successful login.
 */

package com.tecnocampus.LS2.protube_back.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.tecnocampus.LS2.protube_back.domain.User;
import com.tecnocampus.LS2.protube_back.dto.LoginRequestDto;
import com.tecnocampus.LS2.protube_back.repository.UserRepository;
import com.tecnocampus.LS2.protube_back.services.LoginRateLimiter;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.UUID;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Class LoginRateLimitIntegrationTest
 *
 * Verifies end-to-end integration of Spring Security, MockMvc, rate limiter service configurations,
 * and custom exception handlers returning RFC-compliant 429 Too Many Requests responses.
 */
@SpringBootTest(properties = {
        "pro_tube.store.dir=target/test-store/",
        "pro_tube.auth.login-rate-limit.max-attempts=5",
        "pro_tube.auth.login-rate-limit.window-minutes=15"
})
@AutoConfigureMockMvc
@ActiveProfiles("test")
class LoginRateLimitIntegrationTest {

    /** MockMvc instance for simulating HTTP requests against REST controllers. */
    @Autowired
    MockMvc mockMvc;

    /** ObjectMapper instance for serializing request payloads to JSON strings. */
    @Autowired
    ObjectMapper objectMapper;

    /** Repository for managing user test entities in persistence storage. */
    @Autowired
    UserRepository userRepository;

    /** Encoder component for hashing passwords of test users. */
    @Autowired
    PasswordEncoder passwordEncoder;

    /** Rate limiter bean instance under test. */
    @Autowired
    LoginRateLimiter loginRateLimiter;

    /** Mocked Clock bean enabling deterministic time travel simulations during tests. */
    @MockBean
    Clock clock;

    /** Fixed baseline instant reference for time calculations. */
    private final Instant baseTimeInstant = Instant.parse("2026-12-01T12:00:00Z");

    /** Test user Alice entity instance. */
    private User testUserAliceEntity;

    /** Test user Bob entity instance. */
    private User testUserBobEntity;

    /**
     * Sets up test data, mocks clock responses, and creates test user records 
     * with randomized unique usernames and emails before each test execution.
     */
    @BeforeEach
    void setUpTestEnvironment() {
        // Configure mock clock to return deterministic base time
        when(clock.instant()).thenReturn(baseTimeInstant);
        when(clock.getZone()).thenReturn(ZoneOffset.UTC);

        String uniqueRandomSuffix = UUID.randomUUID().toString().substring(0, 8);

        testUserAliceEntity = userRepository.save(new User(
                "rl_alice_" + uniqueRandomSuffix,
                "rl_alice_" + uniqueRandomSuffix + "@example.com",
                passwordEncoder.encode("correct-pass")
        ));

        testUserBobEntity = userRepository.save(new User(
                "rl_bob_" + uniqueRandomSuffix,
                "rl_bob_" + uniqueRandomSuffix + "@example.com",
                passwordEncoder.encode("correct-pass")
        ));
    }

    /**
     * Cleans up rate-limiter entries and deletes test user entities from the database after each test.
     */
    @AfterEach
    void tearDownTestEnvironment() {
        if (testUserAliceEntity != null) {
            loginRateLimiter.reset(testUserAliceEntity.getEmail(), "198.51.100.1");
            loginRateLimiter.reset(testUserAliceEntity.getEmail(), "198.51.100.2");
            if (testUserAliceEntity.getId() != null) {
                userRepository.deleteById(testUserAliceEntity.getId());
            }
        }
        if (testUserBobEntity != null) {
            loginRateLimiter.reset(testUserBobEntity.getEmail(), "198.51.100.1");
            if (testUserBobEntity.getId() != null) {
                userRepository.deleteById(testUserBobEntity.getId());
            }
        }
    }

    /**
     * Tests that exceeding maximum failed login attempts triggers HTTP 429 Too Many Requests,
     * respects Retry-After headers, maintains independent buckets for different users/IPs,
     * and successfully restores access once the 15-minute window expires.
     */
    @Test
    void returns429AfterFiveFailuresAndRecoversWhenWindowExpires() throws Exception {
        // Step 1: Accumulate 5 consecutive failed login attempts
        for (int attemptIndex = 0; attemptIndex < 5; attemptIndex++) {
            performLoginRequest(testUserAliceEntity.getEmail(), "wrong-pass", "198.51.100.1")
                    .andExpect(status().isUnauthorized());
        }

        // Step 2: Verify 6th attempt within the active window is blocked (HTTP 429) even with correct credentials
        performLoginRequest(testUserAliceEntity.getEmail(), "correct-pass", "198.51.100.1")
                .andExpect(status().isTooManyRequests())
                .andExpect(header().string(HttpHeaders.RETRY_AFTER, "900"))
                .andExpect(jsonPath("$.detail").value("Too many failed login attempts. Please try again in 15 minutes."));

        // Step 3: Verify isolation - same IP with different user, and same user with different IP remain unaffected
        performLoginRequest(testUserBobEntity.getEmail(), "correct-pass", "198.51.100.1")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isNotEmpty());

        performLoginRequest(testUserAliceEntity.getEmail(), "correct-pass", "198.51.100.2")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isNotEmpty());

        // Step 4: Advance clock to 14m 59s; verify client is still blocked with 1 second retry-after
        when(clock.instant()).thenReturn(baseTimeInstant.plus(Duration.ofMinutes(14).plusSeconds(59)));
        performLoginRequest(testUserAliceEntity.getEmail(), "correct-pass", "198.51.100.1")
                .andExpect(status().isTooManyRequests())
                .andExpect(header().string(HttpHeaders.RETRY_AFTER, "1"));

        // Step 5: Advance clock to exactly 15 minutes; verify lockout expires and login succeeds
        when(clock.instant()).thenReturn(baseTimeInstant.plus(Duration.ofMinutes(15)));
        performLoginRequest(testUserAliceEntity.getEmail(), "correct-pass", "198.51.100.1")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isNotEmpty());
    }

    /**
     * Tests that a successful login event correctly resets accumulated failure counters.
     */
    @Test
    void successfulLoginResetsFailureCounter() throws Exception {
        // Accumulate 4 failed attempts (just below threshold of 5)
        for (int attemptIndex = 0; attemptIndex < 4; attemptIndex++) {
            performLoginRequest(testUserAliceEntity.getEmail(), "wrong-pass", "198.51.100.1")
                    .andExpect(status().isUnauthorized());
        }

        // Successful login should reset failure counter
        performLoginRequest(testUserAliceEntity.getEmail(), "correct-pass", "198.51.100.1")
                .andExpect(status().isOk());

        // Accumulate another 5 failed attempts after reset
        for (int attemptIndex = 0; attemptIndex < 5; attemptIndex++) {
            performLoginRequest(testUserAliceEntity.getEmail(), "wrong-pass", "198.51.100.1")
                    .andExpect(status().isUnauthorized());
        }

        // 6th failed attempt after reset should now trigger rate-limit blocking (HTTP 429)
        performLoginRequest(testUserAliceEntity.getEmail(), "wrong-pass", "198.51.100.1")
                .andExpect(status().isTooManyRequests());
    }

    /**
     * Helper method constructing and executing a MockMvc POST request to the login endpoint.
     *
     * @param email    The email identifier string.
     * @param password The password string.
     * @param clientIp The remote client IP address string.
     * @return {@link org.springframework.test.web.servlet.ResultActions} for assertion chaining.
     */
    private org.springframework.test.web.servlet.ResultActions performLoginRequest(
            String email,
            String password,
            String clientIp) throws Exception {

        LoginRequestDto loginRequestPayload = new LoginRequestDto(email, password);

        return mockMvc.perform(post("/api/auth/login")
                .with(configureRemoteClientIpAddress(clientIp))
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(loginRequestPayload)));
    }

    /**
     * Spring RequestPostProcessor injecting a custom remote IP address into the mock servlet request.
     *
     * @param ipAddress The IP address string to set.
     * @return {@link RequestPostProcessor}
     */
    private static RequestPostProcessor configureRemoteClientIpAddress(String ipAddress) {
        return servletRequest -> {
            servletRequest.setRemoteAddr(ipAddress);
            return servletRequest;
        };
    }
}