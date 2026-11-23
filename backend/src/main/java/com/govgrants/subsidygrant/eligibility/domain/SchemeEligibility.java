package com.govgrants.subsidygrant.eligibility.domain;

import java.util.List;
import java.util.UUID;

/** Non-persisting eligibility of one beneficiary against one open scheme. */
public record SchemeEligibility(UUID schemeId, String schemeCode, String schemeName,
                                int score, boolean eligible, List<CriterionResult> criterionResults) {}
