package com.govgrants.subsidygrant.compliance.api;

import com.govgrants.subsidygrant.common.api.CurrentActor;
import com.govgrants.subsidygrant.common.response.ApiResponse;
import com.govgrants.subsidygrant.compliance.domain.*;
import com.govgrants.subsidygrant.compliance.service.ComplianceService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
public class ComplianceController {
    private final ComplianceService service;
    public ComplianceController(ComplianceService service){this.service=service;}

    @GetMapping("/applications/{id}/compliance-milestones")
    public ApiResponse<List<ComplianceMilestone>> milestones(@PathVariable UUID id){return ApiResponse.success("Milestones",service.milestones(id));}

    @PostMapping("/compliance/milestones/{id}/evidence")
    public ApiResponse<ComplianceMilestone> submit(@PathVariable UUID id,@RequestParam("file") MultipartFile file,HttpServletRequest http){
        return ApiResponse.success("Evidence submitted",service.submitEvidence(id,file,CurrentActor.require(http)));
    }

    @PostMapping("/compliance/milestones/{id}/review")
    public ApiResponse<ComplianceMilestone> review(@PathVariable UUID id,@RequestBody Map<String,Object> body,HttpServletRequest http){
        boolean verified=Boolean.TRUE.equals(body.get("verified"));
        return ApiResponse.success("Evidence reviewed",service.review(id,verified,body.get("reason")==null?null:body.get("reason").toString(),CurrentActor.require(http)));
    }

    @GetMapping("/compliance/flags")
    public ApiResponse<List<ComplianceFlag>> flags(){return ApiResponse.success("Open compliance flags",service.openFlags());}

    @PostMapping("/compliance/flags/{id}/extend")
    public ApiResponse<ComplianceFlag> extend(@PathVariable UUID id,@RequestBody Map<String,String> body,HttpServletRequest http){
        return ApiResponse.success("Deadline extended",service.extend(id,Instant.parse(body.get("newDueAt")),CurrentActor.require(http)));
    }
    @PostMapping("/compliance/flags/{id}/suspend")
    public ApiResponse<ComplianceFlag> suspend(@PathVariable UUID id,@RequestBody(required=false) Map<String,String> body,HttpServletRequest http){
        return ApiResponse.success("Application suspended",service.suspend(id,body==null?null:body.get("reason"),CurrentActor.require(http)));
    }
    @PostMapping("/compliance/flags/{id}/terminate")
    public ApiResponse<ComplianceFlag> terminate(@PathVariable UUID id,@RequestBody(required=false) Map<String,String> body,HttpServletRequest http){
        return ApiResponse.success("Application terminated",service.terminate(id,body==null?null:body.get("reason"),CurrentActor.require(http)));
    }

    @PostMapping("/compliance/jobs/run-overdue")
    public ApiResponse<Map<String,Integer>> runJob(HttpServletRequest http){
        if(!CurrentActor.require(http).hasRole("ADMIN"))throw new com.govgrants.subsidygrant.common.exception.AccessDeniedException("Only admins may run compliance jobs");
        return ApiResponse.success("Compliance check completed",Map.of("flagsOpened",service.runOverdueCheck(Instant.now())));
    }
}
