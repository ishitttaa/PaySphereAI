package com.paysphere.settlement.dto;

import com.paysphere.settlement.entity.Settlement;
import com.paysphere.settlement.entity.SettlementStatus;

import java.time.Instant;
import java.util.UUID;

public record SettlementResponse(
        UUID id,
        String razorpaySettlementId,
        Long amountPaise,
        Long feesPaise,
        Long taxPaise,
        String currency,
        SettlementStatus status,
        String utr,
        Instant settledAt,
        Instant createdAt,
        Instant updatedAt
) {
    public static SettlementResponse from(Settlement value) {
        return new SettlementResponse(
                value.getId(),
                value.getRazorpaySettlementId(),
                value.getAmountPaise(),
                value.getFeesPaise(),
                value.getTaxPaise(),
                value.getCurrency(),
                value.getStatus(),
                value.getUtr(),
                value.getSettledAt(),
                value.getCreatedAt(),
                value.getUpdatedAt());
    }
}
