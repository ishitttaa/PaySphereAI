package com.paysphere.refund.service;

import com.paysphere.reconciliation.ReconciliationProperties;
import com.paysphere.refund.repository.RefundRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;

/** Finds refunds stuck in PENDING and settles each one against the gateway. */
@Slf4j
@Service
@RequiredArgsConstructor
public class RefundReconciler {

    private final RefundRepository refundRepository;
    private final RefundService refundService;
    private final ReconciliationProperties properties;

    /** Not transactional on purpose: every refund is settled in its own transaction. */
    public Map<String, Integer> reconcilePendingRefunds(Instant now) {
        List<UUID> ids = refundRepository.findStalePendingIds(now.minus(properties.stalePendingRefundAfter()));
        Map<String, Integer> outcomes = new TreeMap<>();
        for (UUID id : ids) {
            try {
                outcomes.merge(refundService.settlePendingRefund(id), 1, Integer::sum);
            } catch (RuntimeException e) {
                // For example the gateway is unreachable: leave the refund PENDING, try again next run.
                log.error("Could not settle pending refund {}: {}", id, e.getMessage());
                outcomes.merge("ERROR", 1, Integer::sum);
            }
        }
        if (!outcomes.isEmpty()) {
            log.info("Pending refund reconciliation: {}", outcomes);
        }
        return outcomes;
    }
}
