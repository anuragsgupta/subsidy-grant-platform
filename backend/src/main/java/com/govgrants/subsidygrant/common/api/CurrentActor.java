package com.govgrants.subsidygrant.common.api;

import com.govgrants.subsidygrant.common.domain.ActorContext;
import com.govgrants.subsidygrant.common.exception.AccessDeniedException;
import com.govgrants.subsidygrant.common.exception.UnauthenticatedException;
import jakarta.servlet.http.HttpServletRequest;

import java.util.Arrays;

/** Reads the {@link ActorContext} that JwtAuthFilter stores on the request. */
public final class CurrentActor {

    private CurrentActor() {}

    public static ActorContext require(HttpServletRequest request) {
        Object ctx = request.getAttribute("actorContext");
        if (ctx instanceof ActorContext actor && actor.userId() != null) return actor;
        throw new UnauthenticatedException("Authentication required");
    }

    public static ActorContext requireRole(HttpServletRequest request, String... roles) {
        ActorContext actor = require(request);
        if (Arrays.stream(roles).noneMatch(actor::hasRole)) {
            throw new AccessDeniedException("This action requires role: " + String.join(" or ", roles));
        }
        return actor;
    }
}
