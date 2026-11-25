package com.govgrants.subsidygrant.analytics.api;

import com.govgrants.subsidygrant.analytics.service.AnalyticsService;
import com.govgrants.subsidygrant.common.api.CurrentActor;
import com.govgrants.subsidygrant.common.response.ApiResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/analytics")
@Tag(name = "Analytics", description = "Fund utilization, pipeline, turnaround, compliance and demand vs budget")
public class AnalyticsController {

    private final AnalyticsService service;

    public AnalyticsController(AnalyticsService service) {
        this.service = service;
    }

    @GetMapping("/utilization")
    public ApiResponse<List<Map<String, Object>>> utilization(@RequestParam(required = false) UUID schemeId,
                                                              @RequestParam(required = false) Long regionId, HttpServletRequest http) {
        return ApiResponse.success("Fund utilization", service.utilization(schemeId, regionId, CurrentActor.require(http)));
    }

    @GetMapping("/pipeline")
    public ApiResponse<List<Map<String, Object>>> pipeline(@RequestParam(required = false) UUID schemeId,
                                                           @RequestParam(required = false) Long regionId, HttpServletRequest http) {
        return ApiResponse.success("Application pipeline", service.pipeline(schemeId, regionId, CurrentActor.require(http)));
    }

    @GetMapping("/turnaround")
    public ApiResponse<List<Map<String, Object>>> turnaround(@RequestParam(required = false) UUID schemeId,
                                                             @RequestParam(required = false) Long regionId, HttpServletRequest http) {
        return ApiResponse.success("Turnaround", service.turnaround(schemeId, regionId, CurrentActor.require(http)));
    }

    @GetMapping("/compliance")
    public ApiResponse<List<Map<String, Object>>> compliance(@RequestParam(required = false) UUID schemeId,
                                                             @RequestParam(required = false) Long regionId, HttpServletRequest http) {
        return ApiResponse.success("Compliance", service.compliance(schemeId, regionId, CurrentActor.require(http)));
    }

    @GetMapping("/regional")
    @Operation(summary = "Per-region budget rollup and compliance rate (ADMIN, FINANCE_APPROVER)")
    public ApiResponse<List<Map<String, Object>>> regional(@RequestParam(required = false) UUID schemeId,
                                                           @RequestParam(required = false) Long regionId, HttpServletRequest http) {
        return ApiResponse.success("Regional summary", service.regional(schemeId, regionId, CurrentActor.require(http)));
    }

    @GetMapping("/demand-vs-budget")
    public ApiResponse<List<Map<String, Object>>> demandVsBudget(@RequestParam(required = false) UUID schemeId,
                                                                 @RequestParam(required = false) Long regionId, HttpServletRequest http) {
        return ApiResponse.success("Demand versus budget", service.demandVsBudget(schemeId, regionId, CurrentActor.require(http)));
    }
}
