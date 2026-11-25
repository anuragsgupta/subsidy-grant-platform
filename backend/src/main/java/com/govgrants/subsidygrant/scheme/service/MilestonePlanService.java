package com.govgrants.subsidygrant.scheme.service;

import com.govgrants.subsidygrant.application.service.ApplicationAccessService;
import com.govgrants.subsidygrant.audit.service.AuditEntry;
import com.govgrants.subsidygrant.audit.service.AuditService;
import com.govgrants.subsidygrant.common.domain.ActorContext;
import com.govgrants.subsidygrant.common.exception.BadRequestException;
import com.govgrants.subsidygrant.common.exception.ConflictException;
import com.govgrants.subsidygrant.common.exception.ResourceNotFoundException;
import com.govgrants.subsidygrant.disbursement.repository.DisbursementTrancheRepository;
import com.govgrants.subsidygrant.scheme.api.MilestonePlanItem;
import com.govgrants.subsidygrant.scheme.api.MilestonePlanResponse;
import com.govgrants.subsidygrant.scheme.domain.MilestoneTemplate;
import com.govgrants.subsidygrant.scheme.domain.Scheme;
import com.govgrants.subsidygrant.scheme.repository.MilestoneTemplateRepository;
import com.govgrants.subsidygrant.scheme.repository.SchemeRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static com.govgrants.subsidygrant.application.service.ApplicationAccessService.ADMIN;
import static com.govgrants.subsidygrant.application.service.ApplicationAccessService.FINANCE_APPROVER;

/** A scheme's disbursement plan (milestone_template rows), used by DisbursementService to generate tranches. */
@Service
public class MilestonePlanService {

    private static final BigDecimal HUNDRED = new BigDecimal("100");

    private final SchemeRepository schemeRepository;
    private final MilestoneTemplateRepository templateRepository;
    private final DisbursementTrancheRepository trancheRepository;
    private final ApplicationAccessService access;
    private final AuditService auditService;

    public MilestonePlanService(SchemeRepository schemeRepository, MilestoneTemplateRepository templateRepository,
                                DisbursementTrancheRepository trancheRepository, ApplicationAccessService access,
                                AuditService auditService) {
        this.schemeRepository = schemeRepository;
        this.templateRepository = templateRepository;
        this.trancheRepository = trancheRepository;
        this.access = access;
        this.auditService = auditService;
    }

    @Transactional(readOnly = true)
    public MilestonePlanResponse get(UUID schemeId, ActorContext actor) {
        access.requireRole(actor, ADMIN, FINANCE_APPROVER);
        scheme(schemeId);
        return new MilestonePlanResponse(trancheRepository.existsByApplication_Scheme_Id(schemeId), items(schemeId));
    }

    @Transactional
    public MilestonePlanResponse replace(UUID schemeId, List<MilestonePlanItem> plan, ActorContext actor) {
        access.requireRole(actor, ADMIN);
        Scheme scheme = scheme(schemeId);
        validate(plan);
        if (trancheRepository.existsByApplication_Scheme_Id(schemeId)) {
            throw new ConflictException("MILESTONE_PLAN_LOCKED",
                    "The milestone plan is read-only: applications under this scheme already have tranches");
        }
        List<MilestonePlanItem> old = items(schemeId);
        templateRepository.deleteBySchemeId(schemeId);
        templateRepository.flush(); // deletes must hit the DB before inserts reuse (scheme_id, sequence)
        templateRepository.saveAll(plan.stream().sorted(Comparator.comparingInt(MilestonePlanItem::sequence))
                .map(i -> MilestoneTemplate.builder().scheme(scheme).sequence(i.sequence()).name(i.name().trim())
                        .description(i.requiredEvidence() == null ? null : i.requiredEvidence().trim())
                        .tranchePercentage(i.tranchePercentage()).dueDays(i.dueDays()).build())
                .toList());
        List<MilestonePlanItem> saved = items(schemeId);
        auditService.record(new AuditEntry("MILESTONE_PLAN_UPDATED", "SCHEME", schemeId.toString(), null,
                Map.of("items", old), Map.of("items", saved), "Milestone plan replaced"), actor);
        return new MilestonePlanResponse(false, saved);
    }

    /** Percentages > 0 summing to exactly 100; sequences exactly 1..n; name required; dueDays >= 0. */
    static void validate(List<MilestonePlanItem> plan) {
        if (plan == null || plan.isEmpty()) throw new BadRequestException("PLAN_EMPTY", "A plan needs at least one milestone");
        BigDecimal sum = BigDecimal.ZERO;
        for (MilestonePlanItem i : plan) {
            if (i.name() == null || i.name().isBlank() || i.name().trim().length() > 200) {
                throw new BadRequestException("INVALID_MILESTONE_NAME", "Each milestone needs a name of at most 200 characters");
            }
            if (i.tranchePercentage() == null || i.tranchePercentage().signum() <= 0
                    || i.tranchePercentage().stripTrailingZeros().scale() > 2) {
                throw new BadRequestException("INVALID_TRANCHE_PERCENTAGE", "Tranche percentages must be > 0 with at most 2 decimals");
            }
            if (i.dueDays() < 0) throw new BadRequestException("INVALID_DUE_DAYS", "Due days must be 0 or more");
            sum = sum.add(i.tranchePercentage());
        }
        if (sum.compareTo(HUNDRED) != 0) {
            throw new BadRequestException("PLAN_PERCENTAGE_SUM", "Tranche percentages must sum to exactly 100 (got " + sum + ")");
        }
        List<Integer> seq = plan.stream().map(MilestonePlanItem::sequence).sorted().toList();
        for (int n = 0; n < seq.size(); n++) {
            if (seq.get(n) != n + 1) {
                throw new BadRequestException("PLAN_SEQUENCE_INVALID", "Sequences must be unique and run 1.." + seq.size());
            }
        }
    }

    private List<MilestonePlanItem> items(UUID schemeId) {
        return templateRepository.findBySchemeIdOrderBySequenceAsc(schemeId).stream().map(MilestonePlanItem::of).toList();
    }

    private Scheme scheme(UUID id) {
        return schemeRepository.findById(id).orElseThrow(() -> new ResourceNotFoundException("Scheme not found: " + id));
    }
}
