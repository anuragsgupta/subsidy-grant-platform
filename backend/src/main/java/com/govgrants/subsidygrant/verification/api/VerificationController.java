package com.govgrants.subsidygrant.verification.api;

import com.govgrants.subsidygrant.application.api.ApplicationResponse;
import com.govgrants.subsidygrant.common.api.CurrentActor;
import com.govgrants.subsidygrant.common.response.ApiResponse;
import com.govgrants.subsidygrant.verification.service.VerificationService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.UUID;

/** Field verification and multi-level review decisions (REQ-VER-*). */
@RestController
@RequestMapping("/api/v1/applications/{id}")
@Tag(name = "Verification", description = "Field reports and review decisions")
public class VerificationController {

    private final VerificationService verification;
    public VerificationController(VerificationService verification) {
        this.verification = verification;
    }

    @PostMapping(value = "/field-report", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Operation(summary = "File a field report with up to 5 photos (assigned FIELD_OFFICER)")
    public ResponseEntity<ApiResponse<FieldReportResponse>> fieldReport(@PathVariable UUID id,
            @Valid @RequestPart("report") FieldReportRequest report,
            @RequestPart(value = "photos", required = false) List<MultipartFile> photos,
            HttpServletRequest http) {
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.success("Field report filed",
                verification.fileFieldReport(id, report, photos, CurrentActor.require(http))));
    }

    @GetMapping("/field-reports")
    public ApiResponse<List<FieldReportResponse>> fieldReports(@PathVariable UUID id, HttpServletRequest http) {
        return ApiResponse.success("Field reports retrieved", verification.fieldReports(id, CurrentActor.require(http)));
    }

    @PostMapping("/decision")
    @Operation(summary = "District / second-district / finance decision: APPROVE, REJECT or RETURN")
    public ApiResponse<ApplicationResponse> decide(@PathVariable UUID id, @Valid @RequestBody DecisionRequest request,
                                                   HttpServletRequest http) {
        return ApiResponse.success("Decision recorded", verification.decideAndView(id, request, CurrentActor.require(http)));
    }

    @GetMapping("/verification-steps")
    public ApiResponse<List<VerificationStepResponse>> steps(@PathVariable UUID id, HttpServletRequest http) {
        return ApiResponse.success("Verification steps retrieved", verification.steps(id, CurrentActor.require(http)));
    }
}
