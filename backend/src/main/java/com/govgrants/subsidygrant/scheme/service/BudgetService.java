package com.govgrants.subsidygrant.scheme.service;

import com.govgrants.subsidygrant.scheme.domain.SchemeRegionBudget;
import com.govgrants.subsidygrant.scheme.repository.SchemeRegionBudgetRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.Optional;
import java.util.UUID;

/**
 * Budget checks and movements per (scheme, region) — BR-BUD-4..7.
 * All methods lock the budget row (PESSIMISTIC_WRITE) and must run inside the caller's transaction.
 */
@Service
@Transactional(propagation = Propagation.MANDATORY)
public class BudgetService {

    private final SchemeRegionBudgetRepository repository;

    public BudgetService(SchemeRegionBudgetRepository repository) {
        this.repository = repository;
    }

    /** BR-BUD-4: amount ≤ remaining. A missing budget row means remaining = 0. */
    public boolean hasRemaining(UUID schemeId, Long regionId, BigDecimal amount) {
        return lock(schemeId, regionId).map(b -> b.getRemaining().compareTo(amount) >= 0).orElse(false);
    }

    /** BR-BUD-6: reserve funds on approval. Returns false (and changes nothing) if insufficient. */
    public boolean tryCommit(UUID schemeId, Long regionId, BigDecimal amount) {
        Optional<SchemeRegionBudget> budget = lock(schemeId, regionId);
        if (budget.isEmpty() || budget.get().getRemaining().compareTo(amount) < 0) return false;
        budget.get().setCommitted(budget.get().getCommitted().add(amount));
        return true;
    }

    /** BR-BUD-7: on tranche PAID, committed −= planned; disbursed += paid. */
    public void recordPayment(UUID schemeId, Long regionId, BigDecimal planned, BigDecimal paid) {
        lock(schemeId, regionId).ifPresent(b -> {
            b.setCommitted(b.getCommitted().subtract(planned).max(BigDecimal.ZERO));
            b.setDisbursed(b.getDisbursed().add(paid));
        });
    }

    /** BR-BUD-7: on TERMINATE, release the planned amounts of cancelled tranches. */
    public void release(UUID schemeId, Long regionId, BigDecimal amount) {
        lock(schemeId, regionId).ifPresent(b -> b.setCommitted(b.getCommitted().subtract(amount).max(BigDecimal.ZERO)));
    }

    private Optional<SchemeRegionBudget> lock(UUID schemeId, Long regionId) {
        if (schemeId == null || regionId == null) return Optional.empty();
        return repository.lockBySchemeAndRegion(schemeId, regionId);
    }
}
