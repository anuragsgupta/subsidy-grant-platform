package com.govgrants.subsidygrant.beneficiary.api;

import com.govgrants.subsidygrant.enums.BeneficiaryType;
import lombok.*;
import java.time.Instant;
import java.util.UUID;
import java.math.BigDecimal;
import java.time.LocalDate;
import com.govgrants.subsidygrant.eligibility.domain.Gender;
import com.govgrants.subsidygrant.eligibility.domain.SocialCategory;

@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class BeneficiaryResponse {
    private UUID id;
    private UUID userId;
    private BeneficiaryType beneficiaryType;
    private String fullName;
    private String identityReference;
    private String email;
    private String phone;
    private String address;
    private String regionCode;
    private Instant createdAt;
    private Instant updatedAt;
    private LocalDate dateOfBirth;
    private BigDecimal annualIncome;
    private BigDecimal landHoldingAcres;
    private BigDecimal houseAreaSqft;
    private Gender gender;
    private SocialCategory socialCategory;
    private Boolean isDisabled;
}
