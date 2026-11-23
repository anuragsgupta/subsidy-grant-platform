package com.govgrants.subsidygrant.beneficiary.api;

import com.govgrants.subsidygrant.application.service.ApplicationAccessService;
import com.govgrants.subsidygrant.beneficiary.domain.DocumentType;
import com.govgrants.subsidygrant.beneficiary.service.BeneficiaryAccessService;
import com.govgrants.subsidygrant.beneficiary.service.BeneficiaryDocumentService;
import com.govgrants.subsidygrant.beneficiary.service.BeneficiaryService;
import com.govgrants.subsidygrant.common.api.CurrentActor;
import com.govgrants.subsidygrant.common.domain.ActorContext;
import com.govgrants.subsidygrant.common.exception.ResourceNotFoundException;
import com.govgrants.subsidygrant.common.response.ApiResponse;
import com.govgrants.subsidygrant.common.response.PagedResponse;
import com.govgrants.subsidygrant.eligibility.domain.SchemeEligibility;
import com.govgrants.subsidygrant.eligibility.service.EligibilityPreviewService;
import com.govgrants.subsidygrant.enums.BeneficiaryType;
import com.govgrants.subsidygrant.user.domain.Region;
import com.govgrants.subsidygrant.user.repository.RegionRepository;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.UUID;

import static com.govgrants.subsidygrant.application.service.ApplicationAccessService.*;

/** Beneficiary profiles and documents (REQ-BEN-*, REQ-DOC-01). */
@RestController
@RequestMapping("/api/v1/beneficiaries")
@Tag(name = "Beneficiaries", description = "Beneficiary profile management")
public class BeneficiaryController {

    private final BeneficiaryService service;
    private final BeneficiaryAccessService beneficiaryAccess;
    private final BeneficiaryDocumentService documents;
    private final ApplicationAccessService access;
    private final RegionRepository regions;
    private final EligibilityPreviewService eligibilityPreview;

    public BeneficiaryController(BeneficiaryService service, BeneficiaryAccessService beneficiaryAccess,
                                 BeneficiaryDocumentService documents, ApplicationAccessService access,
                                 RegionRepository regions, EligibilityPreviewService eligibilityPreview) {
        this.service = service;
        this.beneficiaryAccess = beneficiaryAccess;
        this.documents = documents;
        this.access = access;
        this.regions = regions;
        this.eligibilityPreview = eligibilityPreview;
    }

    @PostMapping
    @Operation(summary = "Register a beneficiary (BENEFICIARY: own profile; ADMIN: any)")
    public ResponseEntity<ApiResponse<BeneficiaryResponse>> create(@Valid @RequestBody CreateBeneficiaryRequest request,
                                                                   HttpServletRequest http) {
        ActorContext actor = CurrentActor.requireRole(http, BENEFICIARY, ADMIN);
        if (actor.hasRole(BENEFICIARY)) request.setUserId(actor.userId());
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.success("Beneficiary registered successfully", service.registerBeneficiary(request)));
    }

    @GetMapping("/me")
    @Operation(summary = "The logged-in beneficiary's own profile")
    public ApiResponse<BeneficiaryResponse> me(HttpServletRequest http) {
        ActorContext actor = CurrentActor.requireRole(http, BENEFICIARY);
        return ApiResponse.success("Beneficiary retrieved", service.getByUserId(actor.userId())
                .orElseThrow(() -> new ResourceNotFoundException("No beneficiary profile yet")));
    }

    @GetMapping("/me/eligibility")
    @Operation(summary = "Live eligibility score of the logged-in beneficiary for every open scheme")
    public ApiResponse<List<SchemeEligibility>> myEligibility(HttpServletRequest http) {
        ActorContext actor = CurrentActor.requireRole(http, BENEFICIARY);
        return ApiResponse.success("Eligibility retrieved", eligibilityPreview.forUser(actor.userId()));
    }

    @GetMapping
    @Operation(summary = "List beneficiaries in the caller's scope")
    public ApiResponse<PagedResponse<BeneficiarySummaryResponse>> list(@RequestParam(defaultValue = "0") int page,
                                                                       @RequestParam(defaultValue = "20") int size,
                                                                       HttpServletRequest http) {
        ActorContext actor = CurrentActor.requireRole(http, ADMIN, DISTRICT_OFFICER, FINANCE_APPROVER, FIELD_OFFICER);
        Pageable p = pageable(page, size);
        if (actor.hasRole(ADMIN)) return ApiResponse.success("Beneficiaries retrieved", PagedResponse.from(service.listBeneficiaries(p)));
        List<String> codes = regions.findAllById(access.scope(actor)).stream().map(Region::getCode).toList();
        return ApiResponse.success("Beneficiaries retrieved",
                PagedResponse.from(service.listByRegionCodes(codes.isEmpty() ? List.of("-") : codes, p)));
    }

    @GetMapping("/{id}")
    public ApiResponse<BeneficiaryResponse> getById(@PathVariable UUID id, HttpServletRequest http) {
        beneficiaryAccess.requireView(id, CurrentActor.require(http));
        return ApiResponse.success("Beneficiary retrieved", service.getById(id));
    }

    @GetMapping("/region/{regionCode}")
    public ApiResponse<PagedResponse<BeneficiarySummaryResponse>> byRegion(@PathVariable String regionCode,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size, HttpServletRequest http) {
        CurrentActor.requireRole(http, ADMIN);
        return ApiResponse.success("Beneficiaries retrieved", PagedResponse.from(service.listByRegion(regionCode, pageable(page, size))));
    }

    @GetMapping("/type/{type}")
    public ApiResponse<PagedResponse<BeneficiarySummaryResponse>> byType(@PathVariable BeneficiaryType type,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size, HttpServletRequest http) {
        CurrentActor.requireRole(http, ADMIN);
        return ApiResponse.success("Beneficiaries retrieved", PagedResponse.from(service.listByType(type, pageable(page, size))));
    }

    @PutMapping("/{id}")
    public ApiResponse<BeneficiaryResponse> update(@PathVariable UUID id, @Valid @RequestBody UpdateBeneficiaryRequest request,
                                                   HttpServletRequest http) {
        beneficiaryAccess.requireEdit(id, CurrentActor.require(http));
        return ApiResponse.success("Beneficiary updated successfully", service.updateBeneficiary(id, request));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable UUID id, HttpServletRequest http) {
        CurrentActor.requireRole(http, ADMIN);
        service.deleteBeneficiary(id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping(value = "/{id}/documents", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Operation(summary = "Upload a document (PDF/JPEG/PNG ≤ 5 MB)")
    public ResponseEntity<ApiResponse<DocumentResponse>> upload(@PathVariable UUID id,
                                                                @RequestParam(defaultValue = "OTHER") DocumentType documentType,
                                                                @RequestPart("file") MultipartFile file,
                                                                HttpServletRequest http) {
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.success("Document uploaded",
                documents.upload(id, documentType, file, CurrentActor.require(http))));
    }

    @GetMapping("/{id}/documents")
    public ApiResponse<List<DocumentResponse>> documents(@PathVariable UUID id, HttpServletRequest http) {
        return ApiResponse.success("Documents retrieved", documents.list(id, CurrentActor.require(http)));
    }

    private static Pageable pageable(int page, int size) {
        return PageRequest.of(Math.max(0, page), Math.min(100, Math.max(1, size)), Sort.by("fullName").ascending());
    }
}
