package com.paysphere.audit.dto;

import com.paysphere.audit.entity.AuditLog;

import java.time.Instant;
import java.util.UUID;

public record AuditLogResponse(
        UUID id,
        UUID actorUserId,
        String actorEmail,
        String action,
        String entityType,
        UUID entityId,
        String description,
        String metadata,
        String ipAddress,
        String userAgent,
        Instant createdAt
) {
    public static AuditLogResponse from(AuditLog value) {
        return new AuditLogResponse(
                value.getId(),
                value.getActorUserId(),
                value.getActorEmail(),
                value.getAction(),
                value.getEntityType(),
                value.getEntityId(),
                value.getDescription(),
                value.getMetadata(),
                value.getIpAddress(),
                value.getUserAgent(),
                value.getCreatedAt());
    }
}
