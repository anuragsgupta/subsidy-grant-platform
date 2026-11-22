package com.govgrants.subsidygrant.application.service;

import com.govgrants.subsidygrant.entity.Application;
import com.govgrants.subsidygrant.enums.ApplicationStatus;
import org.springframework.data.jpa.domain.Specification;

import java.util.Collection;
import java.util.UUID;

/** Composable filters for role-scoped application lists. */
final class ApplicationSpecifications {

    private ApplicationSpecifications() {}

    static Specification<Application> all() {
        return (root, q, cb) -> cb.conjunction();
    }

    static Specification<Application> statusIn(Collection<ApplicationStatus> statuses) {
        return (root, q, cb) -> statuses == null || statuses.isEmpty() ? cb.conjunction() : root.get("status").in(statuses);
    }

    static Specification<Application> regionIn(Collection<Long> regionIds) {
        return (root, q, cb) -> regionIds == null ? cb.conjunction() : root.get("regionId").in(regionIds);
    }

    static Specification<Application> assignedTo(UUID officerId) {
        return (root, q, cb) -> cb.equal(root.get("assignedFieldOfficerId"), officerId);
    }

    static Specification<Application> ownedBy(UUID userId) {
        return (root, q, cb) -> cb.equal(root.get("beneficiary").get("user").get("id"), userId);
    }

    static Specification<Application> scheme(UUID schemeId) {
        return (root, q, cb) -> schemeId == null ? cb.conjunction() : cb.equal(root.get("scheme").get("id"), schemeId);
    }

    static Specification<Application> beneficiary(UUID beneficiaryId) {
        return (root, q, cb) -> beneficiaryId == null ? cb.conjunction()
                : cb.equal(root.get("beneficiary").get("id"), beneficiaryId);
    }

    static Specification<Application> search(String term) {
        return (root, q, cb) -> {
            if (term == null || term.isBlank()) return cb.conjunction();
            String like = "%" + term.trim().toLowerCase() + "%";
            return cb.or(cb.like(cb.lower(root.get("referenceNo")), like),
                    cb.like(cb.lower(root.get("beneficiary").get("fullName")), like));
        };
    }
}
