package com.govgrants.subsidygrant.integration.api;

import com.govgrants.subsidygrant.common.exception.ResourceNotFoundException;
import com.govgrants.subsidygrant.common.response.ApiResponse;
import com.govgrants.subsidygrant.common.response.PagedResponse;
import com.govgrants.subsidygrant.disbursement.domain.DisbursementTranche;
import com.govgrants.subsidygrant.disbursement.repository.DisbursementTrancheRepository;
import com.govgrants.subsidygrant.entity.Application;
import com.govgrants.subsidygrant.enums.SchemeStatus;
import com.govgrants.subsidygrant.repository.ApplicationRepository;
import com.govgrants.subsidygrant.scheme.api.SchemeSummaryResponse;
import com.govgrants.subsidygrant.scheme.service.SchemeService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

/**
 * Read-only surface for external systems (X-API-Key, ROLE_API_CLIENT). Returns no beneficiary PII.
 * Treasury stays in MANUAL mode: payments are still confirmed by finance users, not through this API.
 */
@RestController
@RequestMapping("/api/v1/integration")
@Tag(name = "Integration", description = "Read-only API for external systems (X-API-Key)")
@SecurityRequirement(name = "apiKey")
public class IntegrationController {

    private final SchemeService schemeService;
    private final ApplicationRepository applications;
    private final DisbursementTrancheRepository tranches;

    public IntegrationController(SchemeService schemeService, ApplicationRepository applications,
                                 DisbursementTrancheRepository tranches) {
        this.schemeService = schemeService;
        this.applications = applications;
        this.tranches = tranches;
    }

    public record TrancheStatus(int sequence, BigDecimal amount, DisbursementTranche.Status status,
                                Instant scheduledAt, Instant paidAt, String treasuryReference) {}

    public record ApplicationStatusResponse(String referenceNo, String schemeCode, String status,
                                            BigDecimal approvedAmount, Instant decidedAt, List<TrancheStatus> tranches) {}

    @GetMapping("/schemes")
    @Operation(summary = "List OPEN schemes")
    public ApiResponse<PagedResponse<SchemeSummaryResponse>> schemes(@RequestParam(defaultValue = "0") int page,
                                                                     @RequestParam(defaultValue = "20") int size) {
        PageRequest p = PageRequest.of(Math.max(0, page), Math.min(100, Math.max(1, size)), Sort.by("name").ascending());
        return ApiResponse.success("Schemes retrieved", PagedResponse.from(schemeService.listSchemes(SchemeStatus.OPEN, p)));
    }

    @GetMapping("/applications/{referenceNo}/status")
    @Operation(summary = "Application status and disbursement tranche status by reference number")
    @Transactional(readOnly = true)
    public ApiResponse<ApplicationStatusResponse> status(@PathVariable String referenceNo) {
        Application app = applications.findByReferenceNo(referenceNo)
                .orElseThrow(() -> new ResourceNotFoundException("Application not found: " + referenceNo));
        List<TrancheStatus> list = tranches.findByApplicationIdOrderBySequenceAsc(app.getId()).stream()
                .map(t -> new TrancheStatus(t.getSequence(), t.getAmount(), t.getStatus(), t.getScheduledAt(),
                        t.getPaidAt(), t.getTreasuryReference()))
                .toList();
        return ApiResponse.success("Application status", new ApplicationStatusResponse(app.getReferenceNo(),
                app.getScheme().getCode(), app.getStatus().name(), app.getApprovedAmount(), app.getDecidedAt(), list));
    }
}
