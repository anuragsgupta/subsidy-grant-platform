package com.govgrants.subsidygrant.auth.filter;

import com.govgrants.subsidygrant.audit.domain.ApiClient;
import com.govgrants.subsidygrant.audit.repository.ApiClientRepository;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.List;

/**
 * Authenticates external systems on {@code /api/v1/integration/**} with an {@code X-API-Key} header.
 * The key is matched by its SHA-256 hex digest against active {@link ApiClient} rows; on success the
 * request gets {@code ROLE_API_CLIENT}. A missing or unknown key leaves the request unauthenticated (401).
 */
@Component
public class ApiKeyAuthFilter extends OncePerRequestFilter {

    public static final String HEADER = "X-API-Key";
    public static final String PATH_PREFIX = "/api/v1/integration/";

    private final ApiClientRepository apiClients;

    public ApiKeyAuthFilter(ApiClientRepository apiClients) {
        this.apiClients = apiClients;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return !request.getRequestURI().startsWith(PATH_PREFIX);
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String key = request.getHeader(HEADER);
        if (StringUtils.hasText(key)) {
            apiClients.findByKeyHash(sha256Hex(key.trim())).filter(ApiClient::isActive).ifPresent(client ->
                    SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(
                            client.getName(), null, List.of(new SimpleGrantedAuthority("ROLE_API_CLIENT")))));
        }
        chain.doFilter(request, response);
    }

    /** Same digest as Postgres {@code encode(sha256(convert_to(key, 'UTF8')), 'hex')}. */
    public static String sha256Hex(String value) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
