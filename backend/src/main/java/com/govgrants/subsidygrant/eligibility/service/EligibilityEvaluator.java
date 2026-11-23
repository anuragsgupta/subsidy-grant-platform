package com.govgrants.subsidygrant.eligibility.service;

import com.govgrants.subsidygrant.entity.Beneficiary;
import com.govgrants.subsidygrant.eligibility.domain.*;
import com.govgrants.subsidygrant.scheme.domain.SchemeCriterion;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.Period;
import java.time.ZoneId;
import java.util.*;

@Component
public class EligibilityEvaluator {
    public EligibilityOutcome evaluate(BeneficiaryAttributes attributes, List<SchemeCriterion> criteria) {
        int totalWeight = criteria.stream().mapToInt(SchemeCriterion::getWeight).sum();
        int passedWeight = 0;
        boolean autoRejected = false;
        List<CriterionResult> results = new ArrayList<>();
        List<String> failedMandatory = new ArrayList<>();
        for (SchemeCriterion criterion : criteria) {
            Object value = valueOf(attributes, criterion.getAttribute());
            boolean passed = value != null && matches(value, criterion.getOperator(), criterion.getThreshold());
            int points = passed ? criterion.getWeight() : 0;
            if (passed) passedWeight += points;
            if (criterion.isMandatory() && !passed) {
                autoRejected = true;
                failedMandatory.add(criterion.getDescription() == null
                        ? criterion.getAttribute().name() : criterion.getDescription());
            }
            results.add(new CriterionResult(criterion.getId(), criterion.getDescription(),
                    criterion.isMandatory(), passed, points, String.valueOf(value)));
        }
        int score = totalWeight == 0 ? 0
                : BigDecimal.valueOf(passedWeight * 100L)
                    .divide(BigDecimal.valueOf(totalWeight), 0, RoundingMode.HALF_UP).intValue();
        return new EligibilityOutcome(score, autoRejected, results, failedMandatory);
    }

    /** Age is null (criterion fails, BR-ELG-4) when date of birth is unknown. */
    public BeneficiaryAttributes attributesOf(Beneficiary b) {
        Integer age = b.getDateOfBirth() == null ? null
                : Period.between(b.getDateOfBirth(), LocalDate.now(ZoneId.of("Asia/Kolkata"))).getYears();
        return new BeneficiaryAttributes(age, b.getAnnualIncome(), b.getLandHoldingAcres(), b.getGender(),
                b.getSocialCategory(), b.getIsDisabled(), b.getBeneficiaryType(), b.getRegionCode(), b.getHouseAreaSqft());
    }

    private Object valueOf(BeneficiaryAttributes a, CriterionAttribute attribute) {
        return switch (attribute) {
            case AGE -> a.age();
            case ANNUAL_INCOME -> a.annualIncome();
            case LAND_HOLDING -> a.landHoldingAcres();
            case GENDER -> a.gender();
            case SOCIAL_CATEGORY -> a.socialCategory();
            case IS_DISABLED -> a.isDisabled();
            case BENEFICIARY_TYPE -> a.beneficiaryType();
            case REGION -> a.regionCode();
            case HOUSE_AREA -> a.houseAreaSqft();
        };
    }

    @SuppressWarnings({"unchecked", "rawtypes"})
    boolean matches(Object value, CriterionOperator operator, String raw) {
        try {
            if (operator == CriterionOperator.IN || operator == CriterionOperator.NOT_IN) {
                boolean contains = Arrays.stream(raw.split(",")).map(String::trim)
                        .anyMatch(item -> item.equalsIgnoreCase(String.valueOf(value)));
                return operator == CriterionOperator.IN ? contains : !contains;
            }
            if (operator == CriterionOperator.BETWEEN) {
                String[] parts = raw.split(",");
                return compare(value, parts[0].trim()) >= 0 && compare(value, parts[1].trim()) <= 0;
            }
            int comparison = compare(value, raw);
            return switch (operator) {
                case EQ -> comparison == 0;
                case NEQ -> comparison != 0;
                case GT -> comparison > 0;
                case GTE -> comparison >= 0;
                case LT -> comparison < 0;
                case LTE -> comparison <= 0;
                default -> false;
            };
        } catch (RuntimeException ex) {
            return false;
        }
    }

    @SuppressWarnings({"unchecked", "rawtypes"})
    private int compare(Object value, String raw) {
        if (value instanceof Number) {
            return new BigDecimal(value.toString()).compareTo(new BigDecimal(raw));
        }
        if (value instanceof Boolean) return Boolean.compare((Boolean) value, Boolean.parseBoolean(raw));
        if (value instanceof Enum<?>) return String.valueOf(value).compareToIgnoreCase(raw);
        return String.valueOf(value).compareToIgnoreCase(raw);
    }
}
