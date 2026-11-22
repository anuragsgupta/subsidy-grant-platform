package com.govgrants.subsidygrant.application.service;

import com.govgrants.subsidygrant.common.exception.ConflictException;
import com.govgrants.subsidygrant.enums.ApplicationStatus;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Optional;

import static com.govgrants.subsidygrant.enums.ApplicationStatus.*;

/**
 * The single source of truth for allowed application transitions (requirements §6.1, AC-APP-06.2).
 * New transitions are added as data rows here; nothing else needs to change.
 */
@Component
public class ApplicationTransitionPolicy {

    /** Who may trigger a transition. SYSTEM = internal workflow step. */
    public enum Actor { SYSTEM, BENEFICIARY, ADMIN, FIELD_OFFICER, DISTRICT_OFFICER, FINANCE_APPROVER }

    public record Transition(String id, ApplicationStatus from, ApplicationStatus to, Actor actor) {}

    private static final List<Transition> TRANSITIONS = List.of(
            new Transition("T00", DRAFT, SUBMITTED, Actor.BENEFICIARY),
            new Transition("T01", SUBMITTED, AUTO_REJECTED, Actor.SYSTEM),
            new Transition("T02", SUBMITTED, FIELD_PENDING, Actor.SYSTEM),
            new Transition("T03", FIELD_PENDING, DISTRICT_REVIEW, Actor.FIELD_OFFICER),
            new Transition("T04", DISTRICT_REVIEW, FIELD_PENDING, Actor.DISTRICT_OFFICER),
            new Transition("T05", DISTRICT_REVIEW, REJECTED, Actor.DISTRICT_OFFICER),
            new Transition("T06", DISTRICT_REVIEW, SECOND_REVIEW, Actor.DISTRICT_OFFICER),
            new Transition("T07", DISTRICT_REVIEW, FINANCE_REVIEW, Actor.DISTRICT_OFFICER),
            new Transition("T08", DISTRICT_REVIEW, APPROVED, Actor.DISTRICT_OFFICER),
            new Transition("T09", DISTRICT_REVIEW, BUDGET_HOLD, Actor.SYSTEM),
            new Transition("T10", SECOND_REVIEW, FINANCE_REVIEW, Actor.DISTRICT_OFFICER),
            new Transition("T11", SECOND_REVIEW, REJECTED, Actor.DISTRICT_OFFICER),
            new Transition("T12", SECOND_REVIEW, FIELD_PENDING, Actor.DISTRICT_OFFICER),
            new Transition("T13", SECOND_REVIEW, BUDGET_HOLD, Actor.SYSTEM),
            new Transition("T14", FINANCE_REVIEW, APPROVED, Actor.FINANCE_APPROVER),
            new Transition("T15", FINANCE_REVIEW, BUDGET_HOLD, Actor.SYSTEM),
            new Transition("T16", FINANCE_REVIEW, REJECTED, Actor.FINANCE_APPROVER),
            new Transition("T17", BUDGET_HOLD, FINANCE_REVIEW, Actor.ADMIN),
            new Transition("T18", BUDGET_HOLD, APPROVED, Actor.ADMIN),
            new Transition("T19", APPROVED, CLOSED, Actor.SYSTEM),
            new Transition("T20", APPROVED, TERMINATED, Actor.DISTRICT_OFFICER)
    );

    public Optional<Transition> find(ApplicationStatus from, ApplicationStatus to) {
        return TRANSITIONS.stream().filter(t -> t.from() == from && t.to() == to).findFirst();
    }

    /** Returns the transition or throws 409 INVALID_STATUS_TRANSITION (AC-APP-06.3). */
    public Transition require(ApplicationStatus from, ApplicationStatus to) {
        return find(from, to).orElseThrow(() -> new ConflictException("INVALID_STATUS_TRANSITION",
                "Transition from " + from + " to " + to + " is not allowed"));
    }

    public List<ApplicationStatus> allowedTargets(ApplicationStatus from) {
        return TRANSITIONS.stream().filter(t -> t.from() == from).map(Transition::to).toList();
    }
}
