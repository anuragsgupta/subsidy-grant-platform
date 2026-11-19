package com.govgrants.subsidygrant.scheme.api;

import com.govgrants.subsidygrant.eligibility.domain.*;
import lombok.*;
import java.util.UUID;

@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class SchemeCriterionResponse {
    private UUID id;
    private CriterionAttribute attribute;
    private CriterionOperator operator;
    private String threshold;
    private int weight;
    private boolean mandatory;
    private String description;
}
