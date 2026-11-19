package com.govgrants.subsidygrant.scheme.api;

import com.govgrants.subsidygrant.eligibility.domain.CriterionAttribute;
import com.govgrants.subsidygrant.eligibility.domain.CriterionOperator;
import jakarta.validation.constraints.*;
import lombok.*;

@Getter @Setter @NoArgsConstructor @AllArgsConstructor
public class SchemeCriterionRequest {
    @NotNull private CriterionAttribute attribute;
    @NotNull private CriterionOperator operator;
    @NotBlank @Size(max = 200) private String threshold;
    @Min(1) @Max(100) private int weight;
    private boolean mandatory;
    @Size(max = 500) private String description;
}
