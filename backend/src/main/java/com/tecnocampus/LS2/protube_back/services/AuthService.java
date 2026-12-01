/**
 * @file AuthService.java
 * @description Core authentication service responsible for handling user registration,
 * credential validation during login, rate-limiting checks, user profile retrieval,
 * and data transfer object mapping within the ProTube backend application.
 */

package com.tecnocampus.LS2.protube_back.services;

import com.tecnocampus.LS2.protube_back.domain.User;
import com.tecnocampus.LS2.protube_back.dto.AuthResponseDto;
import com.tecnocampus.LS2.protube_back.dto.LoginRequestDto;
import com.tecnocampus.LS2.protube_back.dto.RegisterRequestDto;
import com.tecnocampus.LS2.protube_back.dto.UserDto;
import com.tecnocampus.LS2.protube_back.exception.ConflictException;
import com.tecnocampus.LS2.protube_back.exception.InvalidRequestException;
import com.tecnocampus.LS2.protube_back.repository.UserRepository;
import com.tecnocampus.LS2.protube_back.security.JwtService;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.regex.Pattern;

/**
 * Class AuthService
 *
 * Implements business logic rules for user account creation, authentication workflows,
 * security token generation, and rate-limiting protection against brute-force login attempts.
 */
@Service
@Transactional
public class AuthService {

    /**
     * Standard compiled regular expression pattern for validating RFC-compliant email address formats.
     */
    private static final Pattern EMAIL_VALIDATION_PATTERN =
            Pattern.compile("^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$");

    /** Repository interface for performing database operations on User entities. */
    private final UserRepository userRepository;

    /** Secure password encoder component for hashing and verifying credentials. */
    private final PasswordEncoder passwordEncoder;

    /** Service component responsible for issuing and validating JSON Web Tokens (JWT). */
    private final JwtService jwtService;

    /** Rate-limiting service component tracking and restricting failed login attempts per client IP and identifier. */
    private final LoginRateLimiter loginRateLimiter;

    /**
     * Constructs a new AuthService instance injecting all required dependency components.
     *
     * @param userRepository   Repository for accessing user persistence storage.
     * @param passwordEncoder  Encoder for securing user passwords.
     * @param jwtService       Service for generating authentication tokens.
     * @param loginRateLimiter Limiter component for controlling authentication request frequency.
     */
    public AuthService(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            JwtService jwtService,
            LoginRateLimiter loginRateLimiter) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.loginRateLimiter = loginRateLimiter;
    }

    /**
     * Registers a new user account after validating input parameters, checking uniqueness constraints,
     * securely hashing the password, and generating an initial JWT session token.
     *
     * @param request The registration data transfer object containing username, email, password, and profile metadata.
     * @return {@link AuthResponseDto} Containing the generated JWT bearer token and user profile details.
     * @throws InvalidRequestException if any input field violates length, format, or nullability constraints.
     * @throws ConflictException if the provided email or username is already registered in the database.
     */
    public AuthResponseDto register(RegisterRequestDto request) {
        // Step 1: Validate request payload existence
        if (request == null) {
            throw new InvalidRequestException("Registration data must not be null");
        }

        // Step 2: Validate username length and constraints
        if (request.username() == null || request.username().trim().length() < 3) {
            throw new InvalidRequestException("Username must be at least 3 characters");
        }
        if (request.username().trim().length() > 50) {
            throw new InvalidRequestException("Username must not exceed 50 characters");
        }

        // Step 3: Validate email format using regex pattern matcher
        if (request.email() == null || !EMAIL_VALIDATION_PATTERN.matcher(request.email().trim()).matches()) {
            throw new InvalidRequestException("Invalid email format");
        }

        // Step 4: Validate password minimum security length
        if (request.password() == null || request.password().length() < 8) {
            throw new InvalidRequestException("Password must be at least 8 characters");
        }

        // Step 5: Normalize and sanitize input strings
        String normalizedEmailAddress = request.email().trim().toLowerCase();
        String normalizedUsernameString = request.username().trim();

        // Step 6: Verify uniqueness constraints against database records
        if (userRepository.existsByEmail(normalizedEmailAddress)) {
            throw new ConflictException("Email already in use");
        }
        if (userRepository.existsByUsername(normalizedUsernameString)) {
            throw new ConflictException("Username already in use");
        }

        // Step 7: Hash raw password securely using configured PasswordEncoder
        String securelyEncodedPasswordString = passwordEncoder.encode(request.password());

        // Step 8: Construct new User entity instance
        User newlyCreatedUserEntity = new User(
                normalizedUsernameString,
                normalizedEmailAddress,
                securelyEncodedPasswordString,
                request.avatarUrl(),
                request.description()
        );

        // Step 9: Persist user entity to database repository
        User persistedUserEntity = userRepository.save(newlyCreatedUserEntity);

        // Step 10: Generate authentication JWT token and return response DTO
        String generatedAuthenticationToken = jwtService.generateToken(persistedUserEntity);
        return new AuthResponseDto(generatedAuthenticationToken, toDto(persistedUserEntity));
    }

    /**
     * Authenticates a user based on login credentials (email or username and password),
     * applying IP-based rate limiting checks and failure recording.
     *
     * @param request  The login request DTO containing the identifier and password.
     * @param clientIp The remote client IP address making the authentication request.
     * @return {@link AuthResponseDto} Containing the session JWT token and user profile details.
     * @throws InvalidRequestException if credentials are missing or blank.
     * @throws BadCredentialsException if authentication fails due to incorrect credentials or non-existent user.
     */
    @Transactional(readOnly = true)
    public AuthResponseDto login(LoginRequestDto request, String clientIp) {
        // Step 1: Validate presence of mandatory login fields
        if (request == null || request.email() == null || request.email().isBlank()
                || request.password() == null || request.password().isBlank()) {
            throw new InvalidRequestException("Email and password are required");
        }

        String authenticationIdentifier = request.email().trim();

        // Step 2: Enforce rate-limiting policy rules prior to database lookup
        loginRateLimiter.checkAllowed(authenticationIdentifier, clientIp);

        // Step 3: Lookup user entity by email (case-insensitive) or username
        User matchedUserEntity = userRepository.findByEmail(authenticationIdentifier.toLowerCase())
                .or(() -> userRepository.findByUsername(authenticationIdentifier))
                .orElse(null);

        // Step 4: Validate password match and account password existence 
        // (Accounts created via external OAuth/Google logins have null passwords)
        if (matchedUserEntity == null || matchedUserEntity.getPassword() == null
                || !passwordEncoder.matches(request.password(), matchedUserEntity.getPassword())) {

            // Record authentication failure for rate limiting calculations
            loginRateLimiter.recordFailure(authenticationIdentifier, clientIp);
            throw new BadCredentialsException("Invalid credentials");
        }

        // Step 5: Reset failure counters upon successful authentication
        loginRateLimiter.reset(authenticationIdentifier, clientIp);

        // Step 6: Generate authentication token and return response DTO
        String issuedAuthenticationToken = jwtService.generateToken(matchedUserEntity);
        return new AuthResponseDto(issuedAuthenticationToken, toDto(matchedUserEntity));
    }

    /**
     * Retrieves the profile data transfer object for the currently authenticated user
     * identified by username or email.
     *
     * @param usernameOrEmail The unique username or email string identifying the user.
     * @return {@link UserDto} Containing public user profile details.
     * @throws BadCredentialsException if the identifier is blank or the user cannot be located.
     */
    @Transactional(readOnly = true)
    public UserDto getCurrentUser(String usernameOrEmail) {
        if (usernameOrEmail == null || usernameOrEmail.isBlank()) {
            throw new BadCredentialsException("Authentication required");
        }

        User locatedUserEntity = userRepository.findByUsername(usernameOrEmail)
                .or(() -> userRepository.findByEmail(usernameOrEmail.toLowerCase()))
                .orElseThrow(() -> new BadCredentialsException("User not found"));

        return toDto(locatedUserEntity);
    }

    /**
     * Maps a persistent User domain entity to a lightweight UserDto data transfer object.
     *
     * @param userEntity The source User entity instance from persistence storage.
     * @return {@link UserDto} The populated data transfer object representing the user.
     */
    public UserDto toDto(User userEntity) {
        return new UserDto(
                userEntity.getId(),
                userEntity.getUsername(),
                userEntity.getEmail(),
                userEntity.getDisplayName(),
                userEntity.getAvatarUrl(),
                userEntity.getDescription()
        );
    }
}