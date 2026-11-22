package com.govgrants.subsidygrant.application.api;

import com.govgrants.subsidygrant.application.service.ApplicationService;
import com.govgrants.subsidygrant.common.api.CurrentActor;
import com.govgrants.subsidygrant.common.response.ApiResponse;
import com.govgrants.subsidygrant.common.response.PagedResponse;
import com.govgrants.subsidygrant.eligibility.domain.EligibilityResult;
import com.govgrants.subsidygrant.enums.ApplicationStatus;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/** Grant applications: submission, role-scoped lookups and admin workflow actions (REQ-APP-*). */
@RestController
@RequestMapping("/api/v1/applications")
@Tag(name = "Applications", description = "Grant application management")
public class ApplicationController {

    private final ApplicationService service;

    public ApplicationController(ApplicationService service) {
        this.service = service;
    }

    @PostMapping
    @Operation(summary = "Create (and by default submit) an application")
    public ResponseEntity<ApiResponse<ApplicationResponse>> create(@Valid @RequestBody CreateApplicationRequest request,
                                                                   HttpServletRequest http) {
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.success("Application created",
                service.create(request, CurrentActor.require(http))));
    }

    @PostMapping("/{id}/submit")
    @Operation(summary = "Submit a draft: scores eligibility and routes to a field officer")
    public ApiResponse<ApplicationResponse> submit(@PathVariable UUID id, HttpServletRequest http) {
        return ApiResponse.success("Application submitted", service.submit(id, CurrentActor.require(http)));
    }

    @GetMapping
    @Operation(summary = "List applications visible to the caller (role-scoped)")
    public ApiResponse<PagedResponse<ApplicationSummaryResponse>> list(
            @RequestParam(required = false) Set<ApplicationStatus> status,
            @RequestParam(required = false) UUID schemeId,
            @RequestParam(required = false) UUID beneficiaryId,
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            HttpServletRequest http) {
        return ApiResponse.success("Applications retrieved", PagedResponse.from(service.list(CurrentActor.require(http),
                status, schemeId, beneficiaryId, search, pageable(page, size, "createdAt"))));
    }

    @GetMapping("/queue")
    @Operation(summary = "Applications awaiting the caller's action")
    public ApiResponse<PagedResponse<ApplicationSummaryResponse>> queue(@RequestParam(defaultValue = "0") int page,
                                                                       @RequestParam(defaultValue = "20") int size,
                                                                       HttpServletRequest http) {
        Pageable p = PageRequest.of(Math.max(0, page), clamp(size), Sort.by("pendingSince").ascending());
        return ApiResponse.success("Work queue retrieved", PagedResponse.from(service.queue(CurrentActor.require(http), p)));
    }

    @GetMapping("/beneficiary/{beneficiaryId}")
    public ApiResponse<PagedResponse<ApplicationSummaryResponse>> byBeneficiary(@PathVariable UUID beneficiaryId,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size, HttpServletRequest http) {
        return ApiResponse.success("Applications retrieved", PagedResponse.from(service.list(CurrentActor.require(http),
                null, null, beneficiaryId, null, pageable(page, size, "createdAt"))));
    }

    @GetMapping("/scheme/{schemeId}")
    public ApiResponse<PagedResponse<ApplicationSummaryResponse>> byScheme(@PathVariable UUID schemeId,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size, HttpServletRequest http) {
        return ApiResponse.success("Applications retrieved", PagedResponse.from(service.list(CurrentActor.require(http),
                null, schemeId, null, null, pageable(page, size, "createdAt"))));
    }

    @GetMapping("/{id}")
    public ApiResponse<ApplicationResponse> get(@PathVariable UUID id, HttpServletRequest http) {
        return ApiResponse.success("Application retrieved", service.get(id, CurrentActor.require(http)));
    }

    @GetMapping("/reference/{referenceNo}")
    public ApiResponse<ApplicationResponse> byReference(@PathVariable String referenceNo, HttpServletRequest http) {
        return ApiResponse.success("Application retrieved", service.getByReference(referenceNo, CurrentActor.require(http)));
    }

    @GetMapping("/{id}/history")
    @Operation(summary = "Status history (beneficiaries see stages and public remarks only)")
    public ApiResponse<List<ApplicationHistoryResponse>> history(@PathVariable UUID id, HttpServletRequest http) {
        return ApiResponse.success("Application history retrieved", service.history(id, CurrentActor.require(http)));
    }

    @GetMapping("/{id}/eligibility")
    @Operation(summary = "Per-criterion eligibility results (hidden from beneficiaries and pre-report field officers)")
    public ApiResponse<List<EligibilityResult>> eligibility(@PathVariable UUID id, HttpServletRequest http) {
        return ApiResponse.success("Eligibility results retrieved", service.eligibilityResults(id, CurrentActor.require(http)));
    }

    @PutMapping("/{id}")
    @Operation(summary = "Edit a draft application")
    public ApiResponse<ApplicationResponse> update(@PathVariable UUID id, @Valid @RequestBody UpdateApplicationRequest request,
                                                   HttpServletRequest http) {
        return ApiResponse.success("Application updated", service.updateDraft(id, request, CurrentActor.require(http)));
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Delete a draft application")
    public ResponseEntity<Void> delete(@PathVariable UUID id, HttpServletRequest http) {
        service.deleteDraft(id, CurrentActor.require(http));
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/assign")
    @Operation(summary = "Assign or reassign the field officer (ADMIN)")
    public ApiResponse<ApplicationResponse> assign(@PathVariable UUID id, @Valid @RequestBody AssignFieldOfficerRequest request,
                                                   HttpServletRequest http) {
        return ApiResponse.success("Field officer assigned", service.assign(id, request.fieldOfficerId(), CurrentActor.require(http)));
    }

    @PostMapping("/{id}/resume")
    @Operation(summary = "Resume from BUDGET_HOLD after re-checking budget (ADMIN)")
    public ApiResponse<ApplicationResponse> resume(@PathVariable UUID id, HttpServletRequest http) {
        return ApiResponse.success("Application resumed", service.resume(id, CurrentActor.require(http)));
    }

    @PostMapping("/{id}/escalate")
    @Operation(summary = "Escalate a pending application")
    public ApiResponse<ApplicationResponse> escalate(@PathVariable UUID id,
                                                     @RequestBody(required = false) Map<String, String> body,
                                                     @RequestParam(required = false) String comment,
                                                     HttpServletRequest http) {
        String text = body != null && body.get("comment") != null ? body.get("comment") : comment;
        return ApiResponse.success("Application escalated", service.escalate(id, text, CurrentActor.require(http)));
    }

    private static Pageable pageable(int page, int size, String sort) {
        return PageRequest.of(Math.max(0, page), clamp(size), Sort.by(sort).descending());
    }

    private static int clamp(int size) {
        return Math.min(100, Math.max(1, size));
    }
}
