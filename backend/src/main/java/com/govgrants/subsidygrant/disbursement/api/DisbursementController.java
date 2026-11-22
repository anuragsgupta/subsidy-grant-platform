package com.govgrants.subsidygrant.disbursement.api;

import com.govgrants.subsidygrant.common.api.CurrentActor;
import com.govgrants.subsidygrant.common.response.ApiResponse;
import com.govgrants.subsidygrant.disbursement.domain.*;
import com.govgrants.subsidygrant.disbursement.service.DisbursementService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
public class DisbursementController {
    private final DisbursementService service;
    public DisbursementController(DisbursementService service){this.service=service;}

    @GetMapping("/applications/{id}/disbursement")
    public ApiResponse<List<DisbursementTranche>> schedule(@PathVariable UUID id, HttpServletRequest http){
        return ApiResponse.success("Disbursement schedule",service.schedule(id,CurrentActor.require(http)));
    }

    @PostMapping("/disbursements/tranches/{id}/release")
    public ApiResponse<DisbursementTranche> release(@PathVariable UUID id,@RequestBody Map<String,String> body,HttpServletRequest http){
        return ApiResponse.success("Tranche released",service.release(id,body.get("treasuryReference"),CurrentActor.require(http)));
    }

    @PostMapping("/disbursements/tranches/{id}/payment-confirmation")
    public ApiResponse<PaymentRecord> confirm(@PathVariable UUID id,@RequestBody Map<String,String> body,HttpServletRequest http){
        return ApiResponse.success("Payment confirmed",service.confirmPayment(id,body.get("treasuryReference"),CurrentActor.require(http)));
    }
}
