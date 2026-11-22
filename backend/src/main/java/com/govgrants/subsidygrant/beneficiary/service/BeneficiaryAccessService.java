package com.govgrants.subsidygrant.beneficiary.service;

import com.govgrants.subsidygrant.application.service.ApplicationAccessService;
import com.govgrants.subsidygrant.common.domain.ActorContext;
import com.govgrants.subsidygrant.common.exception.ResourceNotFoundException;
import com.govgrants.subsidygrant.entity.Beneficiary;
import com.govgrants.subsidygrant.repository.ApplicationRepository;
import com.govgrants.subsidygrant.repository.BeneficiaryRepository;
import com.govgrants.subsidygrant.user.repository.RegionRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

import static com.govgrants.subsidygrant.application.service.ApplicationAccessService.*;

/** Beneficiary visibility (§4.2): own record for BEN, region scope for officers, all for ADMIN. */
@Service
@Transactional(readOnly = true)
public class BeneficiaryAccessService {

    private final BeneficiaryRepository beneficiaries;
    private final ApplicationRepository applications;
    private final ApplicationAccessService access;
    private final RegionRepository regions;

    public BeneficiaryAccessService(BeneficiaryRepository beneficiaries, ApplicationRepository applications,
                                    ApplicationAccessService access, RegionRepository regions) {
        this.beneficiaries = beneficiaries;
        this.applications = applications;
        this.access = access;
        this.regions = regions;
    }

    public boolean canView(Beneficiary b, ActorContext actor) {
        if (actor.hasRole(ADMIN)) return true;
        if (actor.hasRole(BENEFICIARY)) return b.getUser() != null && actor.userId().equals(b.getUser().getId());
        if (actor.hasRole(FIELD_OFFICER)) {
            return applications.findByBeneficiaryId(b.getId(), org.springframework.data.domain.Pageable.ofSize(50))
                    .stream().anyMatch(a -> actor.userId().equals(a.getAssignedFieldOfficerId()));
        }
        Long regionId = b.getRegionCode() == null ? null : regions.findByCode(b.getRegionCode()).map(r -> r.getId()).orElse(null);
        return regionId != null && access.scope(actor).contains(regionId);
    }

    public boolean canEdit(Beneficiary b, ActorContext actor) {
        return actor.hasRole(ADMIN) || (actor.hasRole(BENEFICIARY) && canView(b, actor));
    }

    public Beneficiary requireView(UUID id, ActorContext actor) {
        Beneficiary b = beneficiaries.findById(id).orElseThrow(() -> new ResourceNotFoundException("Beneficiary not found: " + id));
        if (!canView(b, actor)) throw new ResourceNotFoundException("Beneficiary not found: " + id);
        return b;
    }

    public Beneficiary requireEdit(UUID id, ActorContext actor) {
        Beneficiary b = requireView(id, actor);
        if (!canEdit(b, actor)) throw new com.govgrants.subsidygrant.common.exception.AccessDeniedException(
                "You cannot modify this beneficiary");
        return b;
    }
}
