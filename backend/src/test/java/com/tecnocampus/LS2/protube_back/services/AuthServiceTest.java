package com.tecnocampus.LS2.protube_back.services;

import com.tecnocampus.LS2.protube_back.domain.User;
import com.tecnocampus.LS2.protube_back.dto.AuthResponseDto;
import com.tecnocampus.LS2.protube_back.dto.LoginRequestDto;
import com.tecnocampus.LS2.protube_back.dto.RegisterRequestDto;
import com.tecnocampus.LS2.protube_back.dto.UserDto;
import com.tecnocampus.LS2.protube_back.exception.ConflictException;
import com.tecnocampus.LS2.protube_back.exception.InvalidRequestException;
import com.tecnocampus.LS2.protube_back.exception.TooManyLoginAttemptsException;
import com.tecnocampus.LS2.protube_back.repository.UserRepository;
import com.tecnocampus.LS2.protube_back.security.JwtService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {

    @Mock
    UserRepository userRepository;

    @Mock
    PasswordEncoder passwordEncoder;

    @Mock
    JwtService jwtService;

    @Mock
    LoginRateLimiter loginRateLimiter;

    AuthService authService;

    @BeforeEach
    void setUp() {
        authService = new AuthService(userRepository, passwordEncoder, jwtService, loginRateLimiter);
    }

    @Test
    void registerSuccessfullyCreatesUserAndReturnsToken() {
        RegisterRequestDto request = new RegisterRequestDto(
                "alice", "alice@example.com", "password123", "https://avatar.png", "Hello I am Alice"
        );

        when(userRepository.existsByEmail("alice@example.com")).thenReturn(false);
        when(userRepository.existsByUsername("alice")).thenReturn(false);
        when(passwordEncoder.encode("password123")).thenReturn("encodedPassword");

        User savedUser = new User("alice", "alice@example.com", "encodedPassword", "https://avatar.png", "Hello I am Alice");
        savedUser.setId(10L);
        when(userRepository.save(any(User.class))).thenReturn(savedUser);
        when(jwtService.generateToken(savedUser)).thenReturn("mocked-jwt-token");

        AuthResponseDto response = authService.register(request);

        assertThat(response).isNotNull();
        assertThat(response.token()).isEqualTo("mocked-jwt-token");
        assertThat(response.user().id()).isEqualTo(10L);
        assertThat(response.user().username()).isEqualTo("alice");
        assertThat(response.user().email()).isEqualTo("alice@example.com");
        assertThat(response.user().avatarUrl()).isEqualTo("https://avatar.png");
        assertThat(response.user().description()).isEqualTo("Hello I am Alice");

        verify(userRepository).save(any(User.class));
    }

    @Test
    void registerThrowsExceptionWhenRequestIsNull() {
        assertThatThrownBy(() -> authService.register(null))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessageContaining("Registration data must not be null");
    }

    @Test
    void registerThrowsExceptionWhenUsernameIsShort() {
        RegisterRequestDto request = new RegisterRequestDto("al", "al@example.com", "password123", null, null);
        assertThatThrownBy(() -> authService.register(request))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessageContaining("Username must be at least 3 characters");
    }

    @Test
    void registerThrowsExceptionWhenUsernameIsTooLong() {
        String longUsername = "a".repeat(51);
        RegisterRequestDto request = new RegisterRequestDto(longUsername, "al@example.com", "password123", null, null);
        assertThatThrownBy(() -> authService.register(request))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessageContaining("Username must not exceed 50 characters");
    }

    @Test
    void registerThrowsExceptionWhenEmailIsInvalid() {
        RegisterRequestDto request = new RegisterRequestDto("alice", "not-an-email", "password123", null, null);
        assertThatThrownBy(() -> authService.register(request))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessageContaining("Invalid email format");
    }

    @Test
    void registerThrowsExceptionWhenPasswordIsLessThan8Chars() {
        RegisterRequestDto request = new RegisterRequestDto("alice", "alice@example.com", "short", null, null);
        assertThatThrownBy(() -> authService.register(request))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessageContaining("Password must be at least 8 characters");
    }

    @Test
    void registerThrowsConflictWhenEmailAlreadyExists() {
        RegisterRequestDto request = new RegisterRequestDto("alice", "alice@example.com", "password123", null, null);
        when(userRepository.existsByEmail("alice@example.com")).thenReturn(true);

        assertThatThrownBy(() -> authService.register(request))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("Email already in use");

        verify(userRepository, never()).save(any());
    }

    @Test
    void registerThrowsConflictWhenUsernameAlreadyExists() {
        RegisterRequestDto request = new RegisterRequestDto("alice", "alice@example.com", "password123", null, null);
        when(userRepository.existsByEmail("alice@example.com")).thenReturn(false);
        when(userRepository.existsByUsername("alice")).thenReturn(true);

        assertThatThrownBy(() -> authService.register(request))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("Username already in use");

        verify(userRepository, never()).save(any());
    }

    @Test
    void loginSuccessfullyWithEmail() {
        LoginRequestDto request = new LoginRequestDto("alice@example.com", "password123");
        User user = new User("alice", "alice@example.com", "hashedPassword");
        user.setId(1L);
        LoginRateLimiter.Attempt attempt = new LoginRateLimiter.Attempt("user:1", "10.0.0.1", Instant.EPOCH);

        when(userRepository.findByEmail("alice@example.com")).thenReturn(Optional.of(user));
        when(loginRateLimiter.acquire("user:1", "10.0.0.1")).thenReturn(attempt);
        when(passwordEncoder.matches("password123", "hashedPassword")).thenReturn(true);
        when(jwtService.generateToken(user)).thenReturn("jwt-token-123");

        AuthResponseDto response = authService.login(request, "10.0.0.1");

        assertThat(response.token()).isEqualTo("jwt-token-123");
        assertThat(response.user().username()).isEqualTo("alice");
        verify(loginRateLimiter).recordSuccess(attempt);
    }

    @Test
    void loginWithUsernameUsesTheSameAccountKeyAsEmail() {
        LoginRequestDto request = new LoginRequestDto("alice", "password123");
        User user = new User("alice", "alice@example.com", "hashedPassword");
        user.setId(1L);

        when(userRepository.findByEmail("alice")).thenReturn(Optional.empty());
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("password123", "hashedPassword")).thenReturn(true);
        when(jwtService.generateToken(user)).thenReturn("jwt-token-123");

        AuthResponseDto response = authService.login(request, "10.0.0.1");

        assertThat(response.user().email()).isEqualTo("alice@example.com");
        verify(loginRateLimiter).acquire("user:1", "10.0.0.1");
        verify(loginRateLimiter).recordSuccess(any());
    }

    @Test
    void loginThrowsWhenInvalidRequest() {
        assertThatThrownBy(() -> authService.login(null, "10.0.0.1"))
                .isInstanceOf(InvalidRequestException.class);

        assertThatThrownBy(() -> authService.login(new LoginRequestDto("", "password"), "10.0.0.1"))
                .isInstanceOf(InvalidRequestException.class);

        assertThatThrownBy(() -> authService.login(new LoginRequestDto("alice@example.com", ""), "10.0.0.1"))
                .isInstanceOf(InvalidRequestException.class);

        verifyNoInteractions(loginRateLimiter);
    }

    @Test
    void loginThrowsWhenUserNotFoundAndCountsTheNormalizedIdentifier() {
        LoginRequestDto request = new LoginRequestDto(" Bob@Example.com ", "password123");
        when(userRepository.findByEmail("bob@example.com")).thenReturn(Optional.empty());
        when(userRepository.findByUsername("Bob@Example.com")).thenReturn(Optional.empty());

        assertThatThrownBy(() -> authService.login(request, "10.0.0.1"))
                .isInstanceOf(BadCredentialsException.class)
                .hasMessageContaining("Invalid credentials");

        verify(loginRateLimiter).acquire("identifier:bob@example.com", "10.0.0.1");
        verify(loginRateLimiter, never()).recordSuccess(any());
    }

    @Test
    void loginThrowsWhenPasswordDoesNotMatch() {
        LoginRequestDto request = new LoginRequestDto("alice@example.com", "wrongPassword");
        User user = new User("alice", "alice@example.com", "hashedPassword");
        user.setId(1L);

        when(userRepository.findByEmail("alice@example.com")).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("wrongPassword", "hashedPassword")).thenReturn(false);

        assertThatThrownBy(() -> authService.login(request, "10.0.0.1"))
                .isInstanceOf(BadCredentialsException.class)
                .hasMessageContaining("Invalid credentials");

        verify(loginRateLimiter).acquire("user:1", "10.0.0.1");
        verify(loginRateLimiter, never()).recordSuccess(any());
    }

    @Test
    void loginRejectsGoogleAccountWithoutPassword() {
        LoginRequestDto request = new LoginRequestDto("googler@gmail.com", "anyPassword1");
        User user = new User("googler", "googler@gmail.com", null);
        user.setId(3L);
        user.setGoogleSub("google-sub");

        when(userRepository.findByEmail("googler@gmail.com")).thenReturn(Optional.of(user));

        assertThatThrownBy(() -> authService.login(request, "10.0.0.1"))
                .isInstanceOf(BadCredentialsException.class)
                .hasMessageContaining("Invalid credentials");
        verify(loginRateLimiter).acquire("user:3", "10.0.0.1");
        verify(loginRateLimiter, never()).recordSuccess(any());
        verifyNoInteractions(passwordEncoder, jwtService);
    }

    @Test
    void loginRejectsBlockedClientWithoutCheckingThePassword() {
        LoginRequestDto request = new LoginRequestDto("alice@example.com", "password123");
        User user = new User("alice", "alice@example.com", "hashedPassword");
        user.setId(1L);
        when(userRepository.findByEmail("alice@example.com")).thenReturn(Optional.of(user));
        doThrow(new TooManyLoginAttemptsException(600)).when(loginRateLimiter).acquire("user:1", "10.0.0.1");

        assertThatThrownBy(() -> authService.login(request, "10.0.0.1"))
                .isInstanceOf(TooManyLoginAttemptsException.class);

        verifyNoInteractions(passwordEncoder, jwtService);
        verify(loginRateLimiter, never()).recordSuccess(any());
    }

    @Test
    void concurrentWrongPasswordsNeverCheckMoreThanMaxAttemptsPasswords() throws Exception {
        LoginRateLimiter realLimiter = new LoginRateLimiter(5, 50, 15, Clock.systemUTC());
        AuthService service = new AuthService(userRepository, passwordEncoder, jwtService, realLimiter);
        User user = new User("alice", "alice@example.com", "hashedPassword");
        user.setId(1L);
        when(userRepository.findByEmail("alice@example.com")).thenReturn(Optional.of(user));
        // A slow password check widens the gap between "allowed?" and "failed" that let the old code overshoot
        when(passwordEncoder.matches("wrong", "hashedPassword")).thenAnswer(invocation -> {
            Thread.sleep(50);
            return false;
        });

        int threads = 20;
        ExecutorService pool = Executors.newFixedThreadPool(threads);
        CountDownLatch start = new CountDownLatch(1);
        AtomicInteger unauthorized = new AtomicInteger();
        AtomicInteger tooMany = new AtomicInteger();
        try {
            List<Future<?>> futures = new ArrayList<>();
            for (int i = 0; i < threads; i++) {
                futures.add(pool.submit(() -> {
                    start.await();
                    try {
                        service.login(new LoginRequestDto("alice@example.com", "wrong"), "10.0.0.1");
                    } catch (BadCredentialsException e) {
                        unauthorized.incrementAndGet();
                    } catch (TooManyLoginAttemptsException e) {
                        tooMany.incrementAndGet();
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

        assertThat(unauthorized.get()).isEqualTo(5);
        assertThat(tooMany.get()).isEqualTo(threads - 5);
        verify(passwordEncoder, times(5)).matches("wrong", "hashedPassword");
    }

    @Test
    void getCurrentUserReturnsUserDto() {
        User user = new User("alice", "alice@example.com", "hash", "avatar", "bio");
        user.setId(5L);

        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(user));

        UserDto userDto = authService.getCurrentUser("alice");

        assertThat(userDto.id()).isEqualTo(5L);
        assertThat(userDto.username()).isEqualTo("alice");
        assertThat(userDto.email()).isEqualTo("alice@example.com");
        assertThat(userDto.avatarUrl()).isEqualTo("avatar");
        assertThat(userDto.description()).isEqualTo("bio");
    }

    @Test
    void getCurrentUserThrowsWhenNotFound() {
        when(userRepository.findByUsername("unknown")).thenReturn(Optional.empty());
        when(userRepository.findByEmail("unknown")).thenReturn(Optional.empty());

        assertThatThrownBy(() -> authService.getCurrentUser("unknown"))
                .isInstanceOf(BadCredentialsException.class)
                .hasMessageContaining("User not found");
    }

    @Test
    void getCurrentUserThrowsWhenNullOrBlank() {
        assertThatThrownBy(() -> authService.getCurrentUser(null))
                .isInstanceOf(BadCredentialsException.class);

        assertThatThrownBy(() -> authService.getCurrentUser("   "))
                .isInstanceOf(BadCredentialsException.class);
    }
}
