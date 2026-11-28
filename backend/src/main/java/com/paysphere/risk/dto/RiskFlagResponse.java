package com.paysphere.risk.dto;

import com.paysphere.risk.entity.RiskFlag;
import com.paysphere.risk.entity.RiskFlagStatus;
import com.paysphere.risk.entity.RiskSeverity;

import java.time.Instant;
import java.util.UUID;

public record RiskFlagResponse(
        UUID id,
        String entityType,
        UUID entityId,
        String ruleCode,
        RiskSeverity severity,
        String description,
        RiskFlagStatus status,
        UUID reviewedBy,
        Instant reviewedAt,
        String reviewNotes,
        Instant createdAt,
        Instant updatedAt
) {
    public static RiskFlagResponse from(RiskFlag value) {
        return new RiskFlagResponse(
                value.getId(),
                value.getEntityType(),
                value.getEntityId(),
                value.getRuleCode(),
                value.getSeverity(),
                value.getDescription(),
                value.getStatus(),
                value.getReviewedBy(),
                value.getReviewedAt(),
                value.getReviewNotes(),
                value.getCreatedAt(),
                value.getUpdatedAt());
    }
}
