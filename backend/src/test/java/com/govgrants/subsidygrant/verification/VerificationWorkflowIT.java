package com.govgrants.subsidygrant.verification;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.govgrants.subsidygrant.BaseIT;
import org.junit.jupiter.api.Test;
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

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * End-to-end multi-level verification against the Flyway-seeded demo data:
 * beneficiary submits → field report → district → (second district) → finance → APPROVED.
 */
@AutoConfigureMockMvc
class VerificationWorkflowIT extends BaseIT {

    private static final String SCHEME_SBDG = "10000000-0000-4000-8000-000000000001";
    private static final byte[] PNG = {(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0};

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate jdbc;

    @Test
    void lowRiskApplicationIsApprovedByDistrictAndCommitsBudget() throws Exception {
        String ben = newBeneficiary("low");
        UUID appId = submit(ben, "30000.00");
        assertThat(appStatus(appId)).isEqualTo("FIELD_PENDING");

        String fo = login("fo_bhopal", "Officer123");
        fieldReport(fo, appId, "CONSISTENT", "30000.00").andExpect(status().isCreated());
        assertThat(appStatus(appId)).isEqualTo("DISTRICT_REVIEW");

        BigDecimal committedBefore = committed();
        decide(login("do_bhopal", "Officer123"), appId, "APPROVE", null).andExpect(status().isOk());
        assertThat(appStatus(appId)).isEqualTo("APPROVED");
        assertThat(committed().subtract(committedBefore)).isEqualByComparingTo("30000.00");
    }

    @Test
    void highRiskApplicationNeedsSecondDistrictOfficerThenFinance() throws Exception {
        String ben = newBeneficiary("high");
        UUID appId = submit(ben, "40000.00");
        fieldReport(login("fo_bhopal", "Officer123"), appId, "MAJOR_MISMATCH", "40000.00").andExpect(status().isCreated());

        String do1 = login("do_bhopal", "Officer123");
        decide(do1, appId, "APPROVE", null).andExpect(status().isOk());
        assertThat(appStatus(appId)).isEqualTo("SECOND_REVIEW");

        // BR-SOD-1: the first district reviewer cannot also act as second reviewer.
        decide(do1, appId, "APPROVE", null).andExpect(status().isForbidden());

        decide(login("do_bhopal2", "Officer123"), appId, "APPROVE", null).andExpect(status().isOk());
        assertThat(appStatus(appId)).isEqualTo("FINANCE_REVIEW");

        String fa = login("finance", "Officer123");
        decide(fa, appId, "RETURN", "Finance should not be able to return").andExpect(status().isUnprocessableContent());
        decide(fa, appId, "APPROVE", null).andExpect(status().isOk());
        assertThat(appStatus(appId)).isEqualTo("APPROVED");
    }

    @Test
    void rejectionRequiresPublicRemarkAndFieldOfficerOutsideAssignmentIsBlocked() throws Exception {
        String ben = newBeneficiary("rej");
        UUID appId = submit(ben, "20000.00");
        fieldReport(login("fo_vidisha", "Officer123"), appId, "CONSISTENT", "20000.00").andExpect(status().isForbidden());
        fieldReport(login("fo_bhopal", "Officer123"), appId, "CONSISTENT", "20000.00").andExpect(status().isCreated());

        String do1 = login("do_bhopal", "Officer123");
        mvc.perform(post("/api/v1/applications/" + appId + "/decision").header("Authorization", "Bearer " + do1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"decision\":\"REJECT\",\"comment\":\"Documents do not match site\"}"))
                .andExpect(status().isBadRequest());
        decide(login("do_vidisha", "Officer123"), appId, "APPROVE", null).andExpect(status().isForbidden());
        mvc.perform(post("/api/v1/applications/" + appId + "/decision").header("Authorization", "Bearer " + do1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"decision\":\"REJECT\",\"comment\":\"Documents do not match site\",\"publicRemark\":\"Site details did not match\"}"))
                .andExpect(status().isOk());
        assertThat(appStatus(appId)).isEqualTo("REJECTED");
    }

    // ── helpers ────────────────────────────────────────────────────────────────

    private String newBeneficiary(String tag) throws Exception {
        String suffix = tag + System.nanoTime();
        mvc.perform(post("/api/v1/auth/register").contentType(MediaType.APPLICATION_JSON).content("""
                {"username":"ben_%s","password":"Password1","fullName":"Ben %s","email":"ben_%s@example.com"}
                """.formatted(suffix, suffix, suffix))).andExpect(status().isCreated());
        String token = login("ben_" + suffix, "Password1");
        mvc.perform(post("/api/v1/beneficiaries").header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON).content("""
                {"beneficiaryType":"INDIVIDUAL","fullName":"Ben %s","identityReference":"ID-%s","regionCode":"MP-BPL",
                 "dateOfBirth":"1990-01-01","annualIncome":120000,"socialCategory":"SC","gender":"FEMALE","isDisabled":false}
                """.formatted(suffix, suffix))).andExpect(status().isCreated());
        return token;
    }

    private UUID submit(String token, String amount) throws Exception {
        String body = mvc.perform(post("/api/v1/applications").header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"schemeId\":\"" + SCHEME_SBDG + "\",\"requestedAmount\":" + amount + "}"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return UUID.fromString(json.readTree(body).at("/data/id").asText());
    }

    private ResultActions fieldReport(String token, UUID appId, String finding, String amount) throws Exception {
        String report = """
                {"visitDate":"%s","finding":"%s","remarks":"Visited site, verified details","recommendedAmount":%s}
                """.formatted(LocalDate.now(), finding, amount);
        return mvc.perform(multipart("/api/v1/applications/" + appId + "/field-report")
                .file(new MockMultipartFile("report", "", MediaType.APPLICATION_JSON_VALUE, report.getBytes()))
                .file(new MockMultipartFile("photos", "site.png", "image/png", PNG))
                .header("Authorization", "Bearer " + token));
    }

    private ResultActions decide(String token, UUID appId, String decision, String comment) throws Exception {
        String body = comment == null ? "{\"decision\":\"" + decision + "\"}"
                : "{\"decision\":\"" + decision + "\",\"comment\":\"" + comment + "\"}";
        return mvc.perform(post("/api/v1/applications/" + appId + "/decision").header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private String login(String username, String password) throws Exception {
        String body = mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"" + username + "\",\"password\":\"" + password + "\"}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        JsonNode node = json.readTree(body);
        return node.at("/data/accessToken").asText();
    }

    private String appStatus(UUID appId) {
        return jdbc.queryForObject("select status from application where id = ?", String.class, appId);
    }

    private BigDecimal committed() {
        return jdbc.queryForObject("""
                select committed from scheme_region_budget b join region r on r.id = b.region_id
                where b.scheme_id = ?::uuid and r.code = 'MP-BPL'
                """, BigDecimal.class, SCHEME_SBDG);
    }
}
