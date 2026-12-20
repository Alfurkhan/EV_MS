package com.zukunftai.evidyalaya.model;

import java.time.Instant;

public record ActivityFeedItemResponse(
        Long id,
        String eventType,
        String actorName,
        String actorRole,
        String title,
        String description,
        String targetUrl,
        Instant occurredAt
) {
}
