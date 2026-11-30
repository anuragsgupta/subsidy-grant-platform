package com.govgrants.subsidygrant.verification;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.ResultActions;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** Milestone 3 end to end: approval → tranches → evidence → verification → release → payment → closed / flags. */
class DisbursementWorkflowIT extends WorkflowSupport {

    @BeforeEach
    void twoStageScheme() {
        // Two tranches (50/50) due 10 and 20 days after approval, independent of the seeded demo stages.
        jdbc.update("DELETE FROM milestone_template WHERE scheme_id = ?::uuid", SCHEME_SBDG);
        jdbc.update("""
                INSERT INTO milestone_template (scheme_id, sequence, name, tranche_percentage, due_days)
                VALUES (?::uuid, 1, 'Setup', 50, 10), (?::uuid, 2, 'Completion', 50, 10)""", SCHEME_SBDG, SCHEME_SBDG);
    }

    @Test
    void stagedDisbursementFollowsReleaseRulesAndClosesTheApplication() throws Exception {
        String ben = newBeneficiary("m3a");
        UUID appId = approved(ben, "30001.00");
        BigDecimal committedAfterApproval = committed();

        JsonNode tranches = getJson(login("finance", "Officer123"), "/api/v1/applications/" + appId + "/disbursement").at("/data");
        assertThat(tranches).hasSize(2);
        assertThat(tranches.get(0).at("/amount").decimalValue().add(tranches.get(1).at("/amount").decimalValue()))
                .isEqualByComparingTo("30001.00");
        assertThat(tranches.get(1).at("/amount").decimalValue()).isEqualByComparingTo("15000.50");
        UUID t1 = UUID.fromString(tranches.get(0).at("/id").asText()), t2 = UUID.fromString(tranches.get(1).at("/id").asText());
        UUID m1 = UUID.fromString(tranches.get(0).at("/milestoneId").asText()), m2 = UUID.fromString(tranches.get(1).at("/milestoneId").asText());

        String fa = login("finance", "Officer123"), doBpl = login("do_bhopal", "Officer123");
        postJson(fa, "/api/v1/disbursements/tranches/" + t1 + "/release", "{}").andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.errorCode").value("MILESTONE_NOT_VERIFIED"));

        evidence(login("beneficiary", "Beneficiary123"), m1).andExpect(status().isNotFound()); // someone else's milestone
        evidence(ben, m1).andExpect(status().isOk());
        postJson(login("do_vidisha", "Officer123"), "/api/v1/compliance/milestones/" + m1 + "/review", "{\"verified\":true}")
                .andExpect(status().isForbidden());
        postJson(doBpl, "/api/v1/compliance/milestones/" + m1 + "/review", "{\"verified\":true}").andExpect(status().isOk());

        // Tranche 2 is blocked until tranche 1 is paid even once its own milestone is verified.
        evidence(ben, m2).andExpect(status().isOk());
        postJson(doBpl, "/api/v1/compliance/milestones/" + m2 + "/review", "{\"verified\":true}").andExpect(status().isOk());
        postJson(fa, "/api/v1/disbursements/tranches/" + t2 + "/release", "{}").andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.errorCode").value("PREVIOUS_TRANCHE_UNPAID"));

        postJson(fa, "/api/v1/disbursements/tranches/" + t1 + "/release", "{}").andExpect(status().isOk());
        postJson(fa, "/api/v1/disbursements/tranches/" + t1 + "/payment-confirmation", "{}").andExpect(status().isBadRequest());
        postJson(fa, "/api/v1/disbursements/tranches/" + t1 + "/payment-confirmation", "{\"treasuryReference\":\"TRX-1\"}")
                .andExpect(status().isOk());
        assertThat(committed()).isEqualByComparingTo(committedAfterApproval.subtract(new BigDecimal("15000.50")));
        assertThat(appStatus(appId)).isEqualTo("APPROVED");

        postJson(fa, "/api/v1/disbursements/tranches/" + t2 + "/release", "{}").andExpect(status().isOk());
        postJson(fa, "/api/v1/disbursements/tranches/" + t2 + "/payment-confirmation", "{\"treasuryReference\":\"TRX-2\"}")
                .andExpect(status().isOk());
        assertThat(appStatus(appId)).isEqualTo("CLOSED");
        assertThat(committed()).isEqualByComparingTo(committedAfterApproval.subtract(new BigDecimal("30001.00")));

        // Every verification decision and disbursement action left an attributed audit entry.
        assertThat(audited(appId, "APPLICATION_FIELD_REPORT", "FIELD_OFFICER")).isEqualTo(1);
        assertThat(audited(appId, "APPLICATION_DISTRICT_APPROVE", "DISTRICT_OFFICER")).isEqualTo(1);
        assertThat(audited(appId, "DISBURSEMENT_SCHEDULED", "DISTRICT_OFFICER")).isEqualTo(1);
        assertThat(audited(appId, "MILESTONE_VERIFIED", "DISTRICT_OFFICER")).isEqualTo(2);
        assertThat(audited(appId, "TRANCHE_RELEASED", "FINANCE_APPROVER")).isEqualTo(2);
        assertThat(audited(appId, "TRANCHE_PAID", "FINANCE_APPROVER")).isEqualTo(2);
        assertThat(jdbc.queryForObject("""
                SELECT a.new_value->>'treasuryReference' FROM audit_log a JOIN application p ON p.reference_no = a.reference_no
                WHERE p.id = ? AND a.action = 'TRANCHE_PAID' ORDER BY a.id LIMIT 1""", String.class, appId)).isEqualTo("TRX-1");

        // Analytics: finance sees utilization, nobody but admin sees the pipeline.
        assertThat(getJson(fa, "/api/v1/analytics/utilization").at("/data")).isNotEmpty();
        mvc.perform(get("/api/v1/analytics/pipeline").header("Authorization", "Bearer " + fa)).andExpect(status().isForbidden());
        assertThat(getJson(login("admin", "Officer123"), "/api/v1/analytics/pipeline").at("/data")).isNotEmpty();
    }

    @Test
    void overdueJobFlagsOnceAndDistrictOfficerCanExtendThenTerminate() throws Exception {
        String ben = newBeneficiary("m3b");
        UUID appId = approved(ben, "20000.00");
        BigDecimal committedAfterApproval = committed();
        jdbc.update("UPDATE compliance_milestone SET due_at = NOW() - INTERVAL '30 days' WHERE application_id = ?", appId);

        String admin = login("admin", "Officer123"), doBpl = login("do_bhopal", "Officer123");
        postJson(admin, "/api/v1/compliance/jobs/run-overdue", "{}").andExpect(jsonPath("$.data.flagsOpened").value(2));
        postJson(admin, "/api/v1/compliance/jobs/run-overdue", "{}").andExpect(jsonPath("$.data.flagsOpened").value(0));

        JsonNode flags = getJson(doBpl, "/api/v1/compliance/flags?size=100").at("/data/content");
        UUID flag = flags.findValues("id").stream().map(n -> UUID.fromString(n.asText())).filter(id ->
                jdbc.queryForObject("SELECT application_id = ? FROM compliance_flag WHERE id = ?", Boolean.class, appId, id))
                .findFirst().orElseThrow();
        postJson(login("do_vidisha", "Officer123"), "/api/v1/compliance/flags/" + flag + "/suspend", "{\"remark\":\"x\"}")
                .andExpect(status().isForbidden());
        postJson(doBpl, "/api/v1/compliance/flags/" + flag + "/suspend", "{}").andExpect(status().isBadRequest()); // remark mandatory

        postJson(doBpl, "/api/v1/compliance/flags/" + flag + "/extend",
                "{\"remark\":\"Monsoon delay\",\"newDueAt\":\"" + java.time.Instant.now().plus(java.time.Duration.ofDays(30)) + "\"}")
                .andExpect(status().isOk());
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM compliance_milestone WHERE application_id = ? AND status = 'PENDING'",
                Integer.class, appId)).isEqualTo(1);

        UUID other = jdbc.queryForObject("SELECT id FROM compliance_flag WHERE application_id = ? AND status = 'OPEN'", UUID.class, appId);
        postJson(doBpl, "/api/v1/compliance/flags/" + other + "/terminate", "{\"remark\":\"Funds misused\"}").andExpect(status().isOk());
        assertThat(appStatus(appId)).isEqualTo("TERMINATED");
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM disbursement_tranche WHERE application_id = ? AND status = 'CANCELLED'",
                Integer.class, appId)).isEqualTo(2);
        assertThat(committed()).isEqualByComparingTo(committedAfterApproval.subtract(new BigDecimal("20000.00")));

        assertThat(audited(appId, "COMPLIANCE_FLAG_OPENED", "SYSTEM")).isEqualTo(2);
        assertThat(audited(appId, "COMPLIANCE_FLAG_EXTENDED", "DISTRICT_OFFICER")).isEqualTo(1);
        assertThat(audited(appId, "COMPLIANCE_FLAG_TERMINATED", "DISTRICT_OFFICER")).isEqualTo(1);
        assertThat(audited(appId, "APPLICATION_TERMINATE", "DISTRICT_OFFICER")).isEqualTo(1);
    }

    /** audit_log rows for this application's reference number with the given action and actor role. */
    private int audited(UUID appId, String action, String role) {
        return jdbc.queryForObject("""
                SELECT COUNT(*) FROM audit_log a JOIN application p ON p.reference_no = a.reference_no
                WHERE p.id = ? AND a.action = ? AND a.actor_role = ?""", Integer.class, appId, action, role);
    }

    // ── helpers ────────────────────────────────────────────────────────────────

    /** LOW-risk application taken all the way to APPROVED (tranches generated in the same transaction). */
    private UUID approved(String ben, String amount) throws Exception {
        UUID appId = submit(ben, amount);
        fieldReport(login("fo_bhopal", "Officer123"), appId, "CONSISTENT", amount).andExpect(status().isCreated());
        decide(login("do_bhopal", "Officer123"), appId, "APPROVE", null).andExpect(status().isOk());
        assertThat(appStatus(appId)).isEqualTo("APPROVED");
        return appId;
    }

    private ResultActions postJson(String token, String url, String body) throws Exception {
        return mvc.perform(post(url)
                .header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private JsonNode getJson(String token, String url) throws Exception {
        return json.readTree(mvc.perform(get(url)
                .header("Authorization", "Bearer " + token)).andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
    }

    private ResultActions evidence(String token, UUID milestoneId) throws Exception {
        return mvc.perform(multipart("/api/v1/compliance/milestones/" + milestoneId + "/evidence")
                .file(new MockMultipartFile("file", "proof.png", "image/png", PNG)).header("Authorization", "Bearer " + token));
    }
}
