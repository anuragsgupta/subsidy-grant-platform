package com.govgrants.subsidygrant.eligibility.service;

import com.govgrants.subsidygrant.eligibility.domain.*;
import com.govgrants.subsidygrant.enums.BeneficiaryType;
import com.govgrants.subsidygrant.scheme.domain.SchemeCriterion;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class EligibilityEvaluatorTest {
    private final EligibilityEvaluator evaluator = new EligibilityEvaluator();

    @Test
    void scoresWeightedCriteriaAndKeepsExplainableResults() {
        SchemeCriterion income = criterion(CriterionAttribute.ANNUAL_INCOME, CriterionOperator.LTE,
                "100000", 60, true, "Income");
        SchemeCriterion category = criterion(CriterionAttribute.SOCIAL_CATEGORY, CriterionOperator.IN,
                "EWS,SC", 40, false, "Category");

        EligibilityOutcome outcome = evaluator.evaluate(
                new BeneficiaryAttributes(30, new BigDecimal("100000"), BigDecimal.ONE,
                        Gender.FEMALE, SocialCategory.EWS, false, BeneficiaryType.INDIVIDUAL, "MP-VID", null),
                List.of(income, category));

        assertThat(outcome.score()).isEqualTo(100);
        assertThat(outcome.autoRejected()).isFalse();
        assertThat(outcome.criterionResults()).allMatch(CriterionResult::passed);
    }

    @Test
    void appliesInclusiveBetweenAndNullFails() {
        SchemeCriterion age = criterion(CriterionAttribute.AGE, CriterionOperator.BETWEEN,
                "18,30", 50, true, "Age");
        SchemeCriterion income = criterion(CriterionAttribute.ANNUAL_INCOME, CriterionOperator.LTE,
                "100", 50, false, "Income");

        EligibilityOutcome outcome = evaluator.evaluate(
                new BeneficiaryAttributes(30, null, null, null, null, null,
                        BeneficiaryType.INDIVIDUAL, null, null), List.of(age, income));

        assertThat(outcome.score()).isEqualTo(50);
        assertThat(outcome.autoRejected()).isFalse();
        assertThat(outcome.criterionResults().get(1).passed()).isFalse();
    }

    @Test
    void scoresHouseAreaAndMissingHouseAreaFails() {
        SchemeCriterion house = criterion(CriterionAttribute.HOUSE_AREA, CriterionOperator.LTE,
                "1200", 100, true, "House");
        BeneficiaryAttributes small = new BeneficiaryAttributes(30, null, null, null, null, null,
                BeneficiaryType.INDIVIDUAL, null, new BigDecimal("900"));
        BeneficiaryAttributes unknown = new BeneficiaryAttributes(30, null, null, null, null, null,
                BeneficiaryType.INDIVIDUAL, null, null);

        assertThat(evaluator.evaluate(small, List.of(house)).score()).isEqualTo(100);
        assertThat(evaluator.evaluate(unknown, List.of(house)).autoRejected()).isTrue();
    }

    private SchemeCriterion criterion(CriterionAttribute attribute, CriterionOperator operator,
                                     String threshold, int weight, boolean mandatory, String description) {
        return SchemeCriterion.builder().attribute(attribute).operator(operator).threshold(threshold)
                .weight(weight).mandatory(mandatory).description(description).build();
    }
}
