package com.govgrants.subsidygrant.disbursement.api;

import com.govgrants.subsidygrant.common.api.CurrentActor;
import com.govgrants.subsidygrant.common.response.ApiResponse;
import com.govgrants.subsidygrant.disbursement.domain.DisbursementTranche;
import com.govgrants.subsidygrant.disbursement.service.DisbursementService;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
@Tag(name = "Disbursement", description = "Staged disbursement schedule, release and payment confirmation")
public class DisbursementController {

    private final DisbursementService service;

    public DisbursementController(DisbursementService service) {
        this.service = service;
    }

    @GetMapping("/applications/{id}/disbursement")
    public ApiResponse<List<TrancheResponse>> schedule(@PathVariable UUID id, HttpServletRequest http) {
        return ApiResponse.success("Disbursement schedule", service.schedule(id, CurrentActor.require(http)));
    }

    @GetMapping("/disbursements")
    public ApiResponse<List<TrancheResponse>> list(@RequestParam(required = false) Set<DisbursementTranche.Status> status,
                                                   HttpServletRequest http) {
        return ApiResponse.success("Tranches", service.list(status, CurrentActor.require(http)));
    }

    @PostMapping("/disbursements/tranches/{id}/release")
    public ApiResponse<TrancheResponse> release(@PathVariable UUID id, HttpServletRequest http) {
        return ApiResponse.success("Tranche released", service.release(id, CurrentActor.require(http)));
    }

    @PostMapping("/disbursements/tranches/{id}/payment-confirmation")
    public ApiResponse<TrancheResponse> confirm(@PathVariable UUID id, @RequestBody Map<String, String> body,
                                                HttpServletRequest http) {
        return ApiResponse.success("Payment confirmed",
                service.confirmPayment(id, body.get("treasuryReference"), CurrentActor.require(http)));
    }
}
