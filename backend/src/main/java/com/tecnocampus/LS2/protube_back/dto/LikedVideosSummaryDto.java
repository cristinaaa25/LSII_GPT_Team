package com.tecnocampus.LS2.protube_back.dto;

/**
 * Summary of the user's derived "Liked videos" system playlist
 * ({@code GET /api/users/me/liked-videos/summary}).
 */
public record LikedVideosSummaryDto(
        long videoCount,
        String thumbnail) {
}
