package com.paysphere.config;

import com.paysphere.reconciliation.ReconciliationProperties;
import com.paysphere.reconciliation.ReconciliationQueries;
import com.paysphere.reconciliation.ReconciliationReport;
import com.paysphere.refund.entity.RefundStatus;
import com.paysphere.refund.repository.RefundRepository;
import com.paysphere.webhook.entity.WebhookStatus;
import com.paysphere.webhook.repository.WebhookEventRepository;
import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.Gauge;
import io.micrometer.core.instrument.MeterRegistry;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

import java.time.Instant;

@Component
public class PaySphereMetrics {

    private final Counter findings;

    public PaySphereMetrics(MeterRegistry registry, WebhookEventRepository webhooks, RefundRepository refunds,
                            ReconciliationProperties properties, ReconciliationQueries queries) {
        findings = Counter.builder("paysphere.reconciliation.findings")
                .description("Findings from committed reconciliation runs").register(registry);
        Gauge.builder("paysphere.webhooks.failed", webhooks, repository -> repository.countByStatus(WebhookStatus.FAILED))
                .description("Webhooks currently in FAILED state").register(registry);
        Gauge.builder("paysphere.refunds.stale_pending", refunds, repository ->
                        repository.countByStatusAndCreatedAtBefore(RefundStatus.PENDING,
                                Instant.now().minus(properties.stalePendingRefundAfter())))
                .description("PENDING refunds older than the reconciliation threshold").register(registry);
        Gauge.builder("paysphere.ledger.imbalanced", queries, ReconciliationQueries::countUnbalancedTransactions)
                .description("Ledger transactions with unequal debits and credits").register(registry);
    }

    @TransactionalEventListener
    public void reconciliationCommitted(ReconciliationReport report) {
        findings.increment(report.problemsFound());
    }
}
