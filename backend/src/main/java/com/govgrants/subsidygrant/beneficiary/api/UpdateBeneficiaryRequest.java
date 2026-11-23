package com.govgrants.subsidygrant.beneficiary.api;

import jakarta.validation.constraints.*;
import lombok.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import com.govgrants.subsidygrant.eligibility.domain.Gender;
import com.govgrants.subsidygrant.eligibility.domain.SocialCategory;

@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class UpdateBeneficiaryRequest {
    @NotBlank(message = "Full name is required")
    @Size(max = 150)
    private String fullName;

    @Size(max = 100)
    private String identityReference;

    @Email
    @Size(max = 255)
    private String email;

    @Size(max = 20)
    private String phone;

    private String address;

    @Size(max = 30)
    private String regionCode;

    private LocalDate dateOfBirth;
    @DecimalMin(value = "0.00")
    private BigDecimal annualIncome;
    @DecimalMin(value = "0.00")
    private BigDecimal landHoldingAcres;
    @DecimalMin(value = "0.00")
    private BigDecimal houseAreaSqft;
    private Gender gender;
    private SocialCategory socialCategory;
    private Boolean isDisabled;
}
