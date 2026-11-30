package com.govgrants.subsidygrant.auth.api;

import com.govgrants.subsidygrant.auth.filter.ApiKeyAuthFilter;
import com.govgrants.subsidygrant.verification.WorkflowSupport;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

import java.util.UUID;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** Wrong role gets 403 JSON on sensitive endpoints; no token gets 401; disabled users and API keys behave. */
class RoleAccessIT extends WorkflowSupport {

    private static final String ANY_ID = UUID.randomUUID().toString();

    @Test
    void missingTokenIsRejectedWith401Json() throws Exception {
        mvc.perform(get("/api/v1/applications"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.errorCode").value("UNAUTHENTICATED"))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(header().string("Referrer-Policy", "no-referrer"));
    }

    @Test
    void onlyFinanceMayReleaseOrConfirmTranches() throws Exception {
        for (String user : new String[]{"beneficiary:Beneficiary123", "do_bhopal:Officer123", "admin:Officer123"}) {
            String token = token(user);
            forbidden(postJson(token, "/api/v1/disbursements/tranches/" + ANY_ID + "/release", "{}"));
            forbidden(postJson(token, "/api/v1/disbursements/tranches/" + ANY_ID + "/payment-confirmation", "{\"treasuryReference\":\"T\"}"));
        }
    }

    @Test
    void onlyDistrictOfficersMayActionComplianceFlags() throws Exception {
        for (String user : new String[]{"beneficiary:Beneficiary123", "finance:Officer123", "fo_bhopal:Officer123"}) {
            String token = token(user);
            forbidden(postJson(token, "/api/v1/compliance/flags/" + ANY_ID + "/suspend", "{\"remark\":\"x\"}"));
            forbidden(postJson(token, "/api/v1/compliance/flags/" + ANY_ID + "/terminate", "{\"remark\":\"x\"}"));
        }
        forbidden(postJson(token("do_bhopal:Officer123"), "/api/v1/compliance/jobs/run-overdue", "{}"));
    }

    @Test
    void onlyAdminsManageUsersSchemesAndReadAudit() throws Exception {
        String district = token("do_bhopal:Officer123"), finance = token("finance:Officer123"), ben = token("beneficiary:Beneficiary123");
        forbidden(postJson(district, "/api/v1/users", """
                {"username":"sneaky","password":"Password1","fullName":"Sneaky","email":"s@example.com","roleId":1,"regionIds":[]}"""));
        forbidden(mvc.perform(get("/api/v1/users").header("Authorization", "Bearer " + district)));
        forbidden(mvc.perform(patch("/api/v1/users/" + ANY_ID + "/status").header("Authorization", "Bearer " + finance)
                .contentType(MediaType.APPLICATION_JSON).content("{\"active\":false}")));
        forbidden(mvc.perform(get("/api/v1/audit").header("Authorization", "Bearer " + finance)));
        for (String token : new String[]{ben, district}) {
            forbidden(mvc.perform(patch("/api/v1/schemes/" + SCHEME_SBDG + "/status").header("Authorization", "Bearer " + token)
                    .contentType(MediaType.APPLICATION_JSON).content("{\"status\":\"CLOSED\"}")));
        }
        forbidden(mvc.perform(delete("/api/v1/schemes/" + SCHEME_SBDG).header("Authorization", "Bearer " + finance)));

        mvc.perform(get("/api/v1/audit").header("Authorization", "Bearer " + token("admin:Officer123"))).andExpect(status().isOk());
    }

    @Test
    void disabledUserCannotLogIn() throws Exception {
        newBeneficiary("off");
        String username = jdbc.queryForObject("SELECT username FROM app_user WHERE username LIKE 'ben_off%' ORDER BY created_at DESC LIMIT 1", String.class);
        jdbc.update("UPDATE app_user SET active = false WHERE username = ?", username);
        mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"" + username + "\",\"password\":\"Password1\"}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void integrationApiNeedsAValidApiKey() throws Exception {
        String key = "it-key-" + UUID.randomUUID();
        jdbc.update("INSERT INTO api_client (name, key_hash) VALUES (?, ?)", "IT-" + System.nanoTime(), ApiKeyAuthFilter.sha256Hex(key));

        mvc.perform(get("/api/v1/integration/schemes")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/integration/schemes").header("X-API-Key", "wrong")).andExpect(status().isUnauthorized());
        forbidden(mvc.perform(get("/api/v1/integration/schemes").header("Authorization", "Bearer " + token("admin:Officer123"))));
        mvc.perform(get("/api/v1/integration/schemes").header("X-API-Key", key))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.content").isArray());
        mvc.perform(get("/api/v1/integration/applications/NO-SUCH-REF/status").header("X-API-Key", key))
                .andExpect(status().isNotFound());
        // The key opens nothing outside the integration surface.
        mvc.perform(get("/api/v1/schemes").header("X-API-Key", key)).andExpect(status().isUnauthorized());
    }

    // ── helpers ────────────────────────────────────────────────────────────────

    private String token(String userAndPassword) throws Exception {
        String[] parts = userAndPassword.split(":");
        return login(parts[0], parts[1]);
    }

    private ResultActions postJson(String token, String url, String body) throws Exception {
        return mvc.perform(post(url)
                .header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private static void forbidden(ResultActions result) throws Exception {
        result.andExpect(status().isForbidden()).andExpect(jsonPath("$.success").value(false));
    }
}
