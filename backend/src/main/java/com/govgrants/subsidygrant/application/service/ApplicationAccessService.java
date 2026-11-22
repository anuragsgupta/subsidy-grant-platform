package com.govgrants.subsidygrant.application.service;

import com.govgrants.subsidygrant.common.domain.ActorContext;
import com.govgrants.subsidygrant.common.exception.AccessDeniedException;
import com.govgrants.subsidygrant.common.exception.RegionScopeViolationException;
import com.govgrants.subsidygrant.common.exception.ResourceNotFoundException;
import com.govgrants.subsidygrant.entity.Application;
import com.govgrants.subsidygrant.user.repository.RegionRepository;
import org.springframework.stereotype.Service;

import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * Who may see / act on an application (§4.2, BR-SOD-3). Region scope covers descendants,
 * so a finance approver bound to a STATE sees all of its districts.
 */
@Service
public class ApplicationAccessService {

    public static final String BENEFICIARY = "BENEFICIARY";
    public static final String FIELD_OFFICER = "FIELD_OFFICER";
    public static final String DISTRICT_OFFICER = "DISTRICT_OFFICER";
    public static final String FINANCE_APPROVER = "FINANCE_APPROVER";
    public static final String ADMIN = "ADMIN";

    private final RegionRepository regionRepository;

    public ApplicationAccessService(RegionRepository regionRepository) {
        this.regionRepository = regionRepository;
    }

    /** All region ids the actor covers (own regions + descendants). Empty for ADMIN = unrestricted. */
    public Set<Long> scope(ActorContext actor) {
        Set<Long> ids = new LinkedHashSet<>();
        if (actor.regionIds() != null) {
            actor.regionIds().forEach(id -> ids.addAll(regionRepository.findDescendantIds(id)));
        }
        return ids;
    }

    public boolean inScope(Application app, ActorContext actor) {
        if (actor.hasRole(ADMIN)) return true;
        return app.getRegionId() != null && scope(actor).contains(app.getRegionId());
    }

    public boolean isOwner(Application app, ActorContext actor) {
        var user = app.getBeneficiary().getUser();
        return user != null && actor.userId().equals(user.getId());
    }

    public boolean canView(Application app, ActorContext actor) {
        if (actor.hasRole(ADMIN)) return true;
        if (actor.hasRole(BENEFICIARY)) return isOwner(app, actor);
        if (actor.hasRole(FIELD_OFFICER)) return actor.userId().equals(app.getAssignedFieldOfficerId());
        return inScope(app, actor);
    }

    /** 404 rather than 403 so existence is not leaked (AC-APP-03.1). */
    public void requireView(Application app, ActorContext actor) {
        if (!canView(app, actor)) throw new ResourceNotFoundException("Application not found: " + app.getId());
    }

    public void requireRole(ActorContext actor, String... roles) {
        for (String role : roles) if (actor.hasRole(role)) return;
        throw new AccessDeniedException("This action requires role: " + String.join(" or ", roles));
    }

    public void requireScope(Application app, ActorContext actor) {
        if (!inScope(app, actor)) {
            throw new RegionScopeViolationException("Application " + app.getReferenceNo() + " is outside your region");
        }
    }

    /** Region ids for list filtering; null means unrestricted. */
    public List<Long> listScope(ActorContext actor) {
        if (actor.hasRole(ADMIN)) return null;
        Set<Long> s = scope(actor);
        return s.isEmpty() ? List.of(-1L) : List.copyOf(s);
    }
}
