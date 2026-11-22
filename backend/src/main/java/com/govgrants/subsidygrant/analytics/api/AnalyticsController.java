package com.govgrants.subsidygrant.analytics.api;

import com.govgrants.subsidygrant.analytics.service.AnalyticsService;
import com.govgrants.subsidygrant.common.response.ApiResponse;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/analytics")
public class AnalyticsController {
    private final AnalyticsService service;
    public AnalyticsController(AnalyticsService service){this.service=service;}

    @GetMapping("/utilization") public ApiResponse<Map<String,Object>> utilization(){return ApiResponse.success("Utilization",service.utilization());}
    @GetMapping("/compliance") public ApiResponse<Map<String,Object>> compliance(){return ApiResponse.success("Compliance",service.compliance());}
    @GetMapping("/turnaround") public ApiResponse<Map<String,Object>> turnaround(){return ApiResponse.success("Turnaround",service.turnaround());}
    @GetMapping("/pipeline") public ApiResponse<List<Map<String,Object>>> pipeline(){return ApiResponse.success("Application pipeline",service.pipeline());}
    @GetMapping("/demand-vs-budget") public ApiResponse<List<Map<String,Object>>> demandVsBudget(){return ApiResponse.success("Demand versus budget",service.demandVsBudget());}
}
