package com.paysphere.ledger.dto;

import com.paysphere.ledger.entity.LedgerAccount;
import com.paysphere.ledger.entity.LedgerAccountType;

import java.time.Instant;
import java.util.UUID;

public record LedgerAccountResponse(
        UUID id,
        String code,
        String name,
        LedgerAccountType accountType,
        String description,
        Instant createdAt
) {
    public static LedgerAccountResponse from(LedgerAccount value) {
        return new LedgerAccountResponse(
                value.getId(),
                value.getCode(),
                value.getName(),
                value.getAccountType(),
                value.getDescription(),
                value.getCreatedAt());
    }
}
