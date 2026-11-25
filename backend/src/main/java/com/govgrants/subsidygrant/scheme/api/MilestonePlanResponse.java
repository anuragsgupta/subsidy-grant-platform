package com.govgrants.subsidygrant.scheme.api;

import java.util.List;

/** locked = an application under the scheme already has tranches, so the plan can no longer be replaced. */
public record MilestonePlanResponse(boolean locked, List<MilestonePlanItem> items) {}
