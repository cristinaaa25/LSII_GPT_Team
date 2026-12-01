/**
 * @file AuthController.java
 * @description REST API controller handling user authentication endpoints,
 * including user registration, credential login with IP tracking, session logout,
 * and authenticated user profile retrieval within the ProTube backend application.
 */

package com.tecnocampus.LS2.protube_back.controller;

import com.tecnocampus.LS2.protube_back.dto.AuthResponseDto;
import com.tecnocampus.LS2.protube_back.dto.LoginRequestDto;
import com.tecnocampus.LS2.protube_back.dto.MessageDto;
import com.tecnocampus.LS2.protube_back.dto.RegisterRequestDto;
import com.tecnocampus.LS2.protube_back.dto.UserDto;
import com.tecnocampus.LS2.protube_back.services.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.security.Principal;

/**
 * Class AuthController
 *
 * Exposes secure REST endpoints under the '/api/auth' routing path for processing 
 * registration, authentication, token issuance, and user session validation.
 */
@RestController
@RequestMapping("/api/auth")
public class AuthController {

    /** Core authentication business logic service component. */
    private final AuthService authService;

    /**
     * Constructs a new AuthController instance injecting the required AuthService dependency.
     *
     * @param authService The authentication service component.
     */
    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    /**
     * REST endpoint responsible for registering a new user account.
     *
     * @param request Validated registration data transfer object containing account credentials and details.
     * @return {@link ResponseEntity} containing the created {@link AuthResponseDto} and HTTP status 201 (CREATED).
     */
    @PostMapping("/register")
    public ResponseEntity<AuthResponseDto> register(@Valid @RequestBody RegisterRequestDto request) {
        AuthResponseDto authenticationResponseResult = authService.register(request);
        return ResponseEntity.status(HttpStatus.CREATED).body(authenticationResponseResult);
    }

    /**
     * REST endpoint responsible for authenticating users via email/username and password credentials,
     * extracting client IP information for rate-limiting security enforcement.
     *
     * @param request     Validated login request DTO containing identifier and password.
     * @param httpRequest The underlying HTTP servlet request used to extract remote client IP address.
     * @return {@link ResponseEntity} containing the session {@link AuthResponseDto} and HTTP status 200 (OK).
     */
    @PostMapping("/login")
    public ResponseEntity<AuthResponseDto> login(
            @Valid @RequestBody LoginRequestDto request,
            HttpServletRequest httpRequest) {

        // Extract remote client IP address safely for rate-limiting verification
        String remoteClientIpAddressString = httpRequest != null ? httpRequest.getRemoteAddr() : null;

        AuthResponseDto authenticationResponseResult = authService.login(request, remoteClientIpAddressString);
        return ResponseEntity.ok(authenticationResponseResult);
    }

    /**
     * REST endpoint responsible for processing user logout requests.
     * (Client-side stateless JWT tokens are typically cleared on the frontend; 
     * this endpoint provides a standardized success acknowledgment response).
     *
     * @return {@link ResponseEntity} containing a success message DTO and HTTP status 200 (OK).
     */
    @PostMapping("/logout")
    public ResponseEntity<MessageDto> logout() {
        return ResponseEntity.ok(new MessageDto("Logged out successfully"));
    }

    /**
     * REST endpoint retrieving the profile details of the currently authenticated user
     * utilizing the security principal context.
     *
     * @param principal The security principal representing the authenticated session user.
     * @return {@link ResponseEntity} containing the user profile {@link UserDto} and HTTP status 200 (OK).
     * @throws BadCredentialsException if the principal is null or unauthenticated.
     */
    @GetMapping("/me")
    public ResponseEntity<UserDto> me(Principal principal) {
        if (principal == null) {
            throw new BadCredentialsException("Authentication required");
        }

        UserDto currentUserProfileDto = authService.getCurrentUser(principal.getName());
        return ResponseEntity.ok(currentUserProfileDto);
    }
}