package com.govgrants.subsidygrant.verification;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.govgrants.subsidygrant.BaseIT;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Shared HTTP helpers for workflow integration tests (seeded demo users and the SBDG scheme). */
@AutoConfigureMockMvc
public abstract class WorkflowSupport extends BaseIT {

    protected static final String SCHEME_SBDG = "10000000-0000-4000-8000-000000000001";
    protected static final byte[] PNG = {(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0};

    @Autowired protected MockMvc mvc;
    @Autowired protected ObjectMapper json;
    @Autowired protected JdbcTemplate jdbc;

    // ── helpers ────────────────────────────────────────────────────────────────

    protected String newBeneficiary(String tag) throws Exception {
        String suffix = tag + System.nanoTime();
        mvc.perform(post("/api/v1/auth/register").contentType(MediaType.APPLICATION_JSON).content("""
                {"username":"ben_%s","password":"Password1","fullName":"Ben %s","email":"ben_%s@example.com"}
                """.formatted(suffix, suffix, suffix))).andExpect(status().isCreated());
        String token = login("ben_" + suffix, "Password1");
        mvc.perform(post("/api/v1/beneficiaries").header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON).content("""
                {"beneficiaryType":"INDIVIDUAL","fullName":"Ben %s","identityReference":"ID-%s","regionCode":"MP-BPL",
                 "dateOfBirth":"1990-01-01","annualIncome":120000,"socialCategory":"SC","gender":"FEMALE","isDisabled":false,
                 "landHoldingAcres":2,"houseAreaSqft":800}
                """.formatted(suffix, suffix))).andExpect(status().isCreated());
        return token;
    }

    protected UUID submit(String token, String amount) throws Exception {
        String body = mvc.perform(post("/api/v1/applications").header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"schemeId\":\"" + SCHEME_SBDG + "\",\"requestedAmount\":" + amount + "}"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return UUID.fromString(json.readTree(body).at("/data/id").asText());
    }

    protected ResultActions fieldReport(String token, UUID appId, String finding, String amount) throws Exception {
        String report = """
                {"visitDate":"%s","finding":"%s","remarks":"Visited site, verified details","recommendedAmount":%s}
                """.formatted(LocalDate.now(), finding, amount);
        return mvc.perform(multipart("/api/v1/applications/" + appId + "/field-report")
                .file(new MockMultipartFile("report", "", MediaType.APPLICATION_JSON_VALUE, report.getBytes()))
                .file(new MockMultipartFile("photos", "site.png", "image/png", PNG))
                .header("Authorization", "Bearer " + token));
    }

    protected ResultActions decide(String token, UUID appId, String decision, String comment) throws Exception {
        String body = comment == null ? "{\"decision\":\"" + decision + "\"}"
                : "{\"decision\":\"" + decision + "\",\"comment\":\"" + comment + "\"}";
        return mvc.perform(post("/api/v1/applications/" + appId + "/decision").header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    protected String login(String username, String password) throws Exception {
        String body = mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"" + username + "\",\"password\":\"" + password + "\"}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        JsonNode node = json.readTree(body);
        return node.at("/data/accessToken").asText();
    }

    protected String appStatus(UUID appId) {
        return jdbc.queryForObject("select status from application where id = ?", String.class, appId);
    }

    protected BigDecimal committed() {
        return jdbc.queryForObject("""
                select committed from scheme_region_budget b join region r on r.id = b.region_id
                where b.scheme_id = ?::uuid and r.code = 'MP-BPL'
                """, BigDecimal.class, SCHEME_SBDG);
    }
}
