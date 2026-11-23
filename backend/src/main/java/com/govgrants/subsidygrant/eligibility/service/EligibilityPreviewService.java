package com.govgrants.subsidygrant.eligibility.service;

import com.govgrants.subsidygrant.common.exception.ResourceNotFoundException;
import com.govgrants.subsidygrant.eligibility.domain.BeneficiaryAttributes;
import com.govgrants.subsidygrant.eligibility.domain.EligibilityOutcome;
import com.govgrants.subsidygrant.eligibility.domain.SchemeEligibility;
import com.govgrants.subsidygrant.repository.BeneficiaryRepository;
import com.govgrants.subsidygrant.scheme.repository.SchemeCriterionRepository;
import com.govgrants.subsidygrant.scheme.repository.SchemeRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;

/** Scores a beneficiary against every open scheme without saving anything. */
@Service
@Transactional(readOnly = true)
public class EligibilityPreviewService {
    private final BeneficiaryRepository beneficiaries;
    private final SchemeRepository schemes;
    private final SchemeCriterionRepository criteria;
    private final EligibilityEvaluator evaluator;

    public EligibilityPreviewService(BeneficiaryRepository beneficiaries, SchemeRepository schemes,
                                     SchemeCriterionRepository criteria, EligibilityEvaluator evaluator) {
        this.beneficiaries = beneficiaries;
        this.schemes = schemes;
        this.criteria = criteria;
        this.evaluator = evaluator;
    }

    public List<SchemeEligibility> forUser(UUID userId) {
        BeneficiaryAttributes attrs = evaluator.attributesOf(beneficiaries.findByUserId(userId)
                .orElseThrow(() -> new ResourceNotFoundException("No beneficiary profile yet")));
        return schemes.findAllOpenAndInWindow(LocalDate.now(ZoneId.of("Asia/Kolkata"))).stream().map(s -> {
            EligibilityOutcome o = evaluator.evaluate(attrs, criteria.findBySchemeIdOrderByCreatedAtAsc(s.getId()));
            return new SchemeEligibility(s.getId(), s.getCode(), s.getName(), o.score(), !o.autoRejected(), o.criterionResults());
        }).toList();
    }
}
