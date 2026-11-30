package com.govgrants.subsidygrant.verification;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

import java.math.BigDecimal;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * End-to-end multi-level verification against the Flyway-seeded demo data:
 * beneficiary submits → field report → district → (second district) → finance → APPROVED.
 */
class VerificationWorkflowIT extends WorkflowSupport {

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
    void unknownRegionCodeIsRejectedSoApplicationsCanRoute() throws Exception {
        String admin = login("admin", "Officer123");
        mvc.perform(post("/api/v1/beneficiaries").header("Authorization", "Bearer " + admin)
                .contentType(MediaType.APPLICATION_JSON).content("""
                {"beneficiaryType":"INDIVIDUAL","fullName":"Bad Region","identityReference":"ID-badregion-%s","regionCode":"Bhopal"}
                """.formatted(System.nanoTime()))).andExpect(status().isBadRequest());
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
}
