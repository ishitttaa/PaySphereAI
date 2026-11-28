package com.paysphere.reconciliation;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.time.Duration;
import java.util.stream.Stream;

@ConfigurationProperties("app.reconciliation")
public record ReconciliationProperties(
        Duration stalePendingRefundAfter,
        Duration orderLookback,
        Duration paymentLookback,
        Duration paymentGrace,
        int maxPerRun
) {
    public ReconciliationProperties {
        if (Stream.of(stalePendingRefundAfter, orderLookback, paymentLookback, paymentGrace)
                .anyMatch(value -> value == null || value.isNegative() || value.isZero()) || maxPerRun < 1) {
            throw new IllegalArgumentException("Reconciliation durations and batch size must be positive");
        }
    }
}
