package com.govgrants.subsidygrant.compliance.api;

import com.govgrants.subsidygrant.common.api.CurrentActor;
import com.govgrants.subsidygrant.common.exception.AccessDeniedException;
import com.govgrants.subsidygrant.common.exception.BadRequestException;
import com.govgrants.subsidygrant.common.response.ApiResponse;
import com.govgrants.subsidygrant.common.response.PagedResponse;
import com.govgrants.subsidygrant.compliance.domain.ComplianceFlag;
import com.govgrants.subsidygrant.compliance.domain.ComplianceMilestone;
import com.govgrants.subsidygrant.compliance.service.ComplianceService;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.data.domain.PageRequest;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.time.Instant;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
@Tag(name = "Compliance", description = "Milestone evidence, verification and compliance flags")
public class ComplianceController {

    private final ComplianceService service;

    public ComplianceController(ComplianceService service) {
        this.service = service;
    }

    @GetMapping("/applications/{id}/compliance-milestones")
    public ApiResponse<List<MilestoneResponse>> forApplication(@PathVariable UUID id, HttpServletRequest http) {
        return ApiResponse.success("Milestones", service.forApplication(id, CurrentActor.require(http)));
    }

    @GetMapping("/compliance/milestones")
    public ApiResponse<List<MilestoneResponse>> milestones(@RequestParam(required = false) Set<ComplianceMilestone.Status> status,
                                                           HttpServletRequest http) {
        return ApiResponse.success("Milestones", service.list(status, CurrentActor.require(http)));
    }

    @PostMapping("/compliance/milestones/{id}/evidence")
    public ApiResponse<MilestoneResponse> submit(@PathVariable UUID id, @RequestParam("file") MultipartFile file,
                                                 HttpServletRequest http) {
        return ApiResponse.success("Evidence submitted", service.submitEvidence(id, file, CurrentActor.require(http)));
    }

    /** Body: {"verified": true} or {"verified": false, "reason": "..."}. */
    @PostMapping("/compliance/milestones/{id}/review")
    public ApiResponse<MilestoneResponse> review(@PathVariable UUID id, @RequestBody Map<String, Object> body,
                                                 HttpServletRequest http) {
        Object reason = body.get("reason");
        return ApiResponse.success("Evidence reviewed", service.review(id, Boolean.TRUE.equals(body.get("verified")),
                reason == null ? null : reason.toString(), CurrentActor.require(http)));
    }

    @GetMapping("/compliance/flags")
    public ApiResponse<PagedResponse<FlagResponse>> flags(@RequestParam(required = false) Set<ComplianceFlag.Status> status,
                                                          @RequestParam(defaultValue = "0") int page,
                                                          @RequestParam(defaultValue = "20") int size,
                                                          HttpServletRequest http) {
        return ApiResponse.success("Compliance flags", PagedResponse.from(service.flags(status, CurrentActor.require(http),
                PageRequest.of(Math.max(0, page), Math.min(100, Math.max(1, size))))));
    }

    @PostMapping("/compliance/flags/{id}/extend")
    public ApiResponse<FlagResponse> extend(@PathVariable UUID id, @RequestBody Map<String, String> body, HttpServletRequest http) {
        Instant newDue;
        try {
            newDue = Instant.parse(body.get("newDueAt"));
        } catch (DateTimeParseException | NullPointerException e) {
            throw new BadRequestException("INVALID_DUE_DATE", "newDueAt must be an ISO-8601 instant, e.g. 2026-12-31T00:00:00Z");
        }
        return ApiResponse.success("Deadline extended", service.extend(id, newDue, body.get("remark"), CurrentActor.require(http)));
    }

    @PostMapping("/compliance/flags/{id}/suspend")
    public ApiResponse<FlagResponse> suspend(@PathVariable UUID id, @RequestBody Map<String, String> body, HttpServletRequest http) {
        return ApiResponse.success("Disbursement suspended", service.suspend(id, body.get("remark"), CurrentActor.require(http)));
    }

    @PostMapping("/compliance/flags/{id}/terminate")
    public ApiResponse<FlagResponse> terminate(@PathVariable UUID id, @RequestBody Map<String, String> body, HttpServletRequest http) {
        return ApiResponse.success("Application terminated", service.terminate(id, body.get("remark"), CurrentActor.require(http)));
    }

    /** Manual trigger of the daily job (demo / ops). */
    @PostMapping("/compliance/jobs/run-overdue")
    public ApiResponse<Map<String, Integer>> runJob(HttpServletRequest http) {
        if (!CurrentActor.require(http).hasRole("ADMIN")) throw new AccessDeniedException("Only admins may run compliance jobs");
        Instant now = Instant.now();
        return ApiResponse.success("Compliance check completed",
                Map.of("flagsOpened", service.runOverdueCheck(now), "remindersSent", service.sendReminders(now)));
    }
}
