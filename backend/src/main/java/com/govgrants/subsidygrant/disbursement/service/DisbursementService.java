package com.govgrants.subsidygrant.disbursement.service;

import com.govgrants.subsidygrant.application.domain.ApplicationApprovedEvent;
import com.govgrants.subsidygrant.common.exception.AccessDeniedException;
import com.govgrants.subsidygrant.common.exception.ResourceNotFoundException;
import com.govgrants.subsidygrant.disbursement.domain.*;
import com.govgrants.subsidygrant.disbursement.repository.*;
import com.govgrants.subsidygrant.entity.Application;
import com.govgrants.subsidygrant.compliance.domain.ComplianceMilestone;
import com.govgrants.subsidygrant.compliance.repository.ComplianceMilestoneRepository;
import com.govgrants.subsidygrant.common.domain.ActorContext;
import com.govgrants.subsidygrant.notification.service.NotificationService;
import com.govgrants.subsidygrant.repository.ApplicationRepository;
import com.govgrants.subsidygrant.scheme.domain.MilestoneTemplate;
import com.govgrants.subsidygrant.scheme.repository.MilestoneTemplateRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class DisbursementService {
    private final DisbursementTrancheRepository trancheRepository;
    private final PaymentRecordRepository paymentRepository;
    private final ComplianceMilestoneRepository milestoneRepository;
    private final MilestoneTemplateRepository templateRepository;
    private final ApplicationRepository applicationRepository;
    private final NotificationService notifications;

    /** Runs in the approval transaction, after status is committed by JPA but before commit. */
    @TransactionalEventListener(phase = TransactionPhase.BEFORE_COMMIT)
    @Transactional
    public void onApplicationApproved(ApplicationApprovedEvent event) {
        Application app = event.application();
        if (trancheRepository.existsByApplicationId(app.getId())) return;
        generate(app);
    }

    @Transactional
    public void generate(Application app) {
        List<MilestoneTemplate> templates = templateRepository.findBySchemeIdOrderBySequenceAsc(app.getScheme().getId());
        BigDecimal approved = app.getApprovedAmount() == null ? app.getRequestedAmount() : app.getApprovedAmount();
        approved = approved.setScale(2, RoundingMode.HALF_UP);
        List<DisbursementTranche> tranches = generateTranches(app, approved, templates);
        Instant now = Instant.now();
        for (int i=0;i<tranches.size();i++) {
            DisbursementTranche tranche=trancheRepository.save(tranches.get(i));
            MilestoneTemplate template = i < templates.size() ? templates.get(i) : null;
            String name = template == null ? "Utilization evidence" : template.getName();
            String description = template == null ? "Submit evidence of grant utilization" : template.getDescription();
            int dueDays = template == null ? 90 : template.getDueDays();
            ComplianceMilestone milestone=ComplianceMilestone.builder().application(app).tranche(tranche)
                    .sequence(i+1).name(name).description(description)
                    .dueAt(now.plus(dueDays, ChronoUnit.DAYS)).status(ComplianceMilestone.Status.PENDING).build();
            milestoneRepository.save(milestone);
        }
    }

    public static List<BigDecimal> calculateTrancheAmounts(BigDecimal approvedAmount, List<BigDecimal> percentages) {
        BigDecimal total=approvedAmount.setScale(2, RoundingMode.HALF_UP);
        if(percentages.isEmpty())return List.of(total);
        BigDecimal sum=new BigDecimal("0.00");
        List<BigDecimal> amounts=new ArrayList<>();
        for(int i=0;i<percentages.size();i++){
            if(i==percentages.size()-1){ amounts.add(total.subtract(sum).setScale(2,RoundingMode.HALF_UP)); }
            else { BigDecimal amount=total.multiply(percentages.get(i)).divide(new BigDecimal("100"),2,RoundingMode.HALF_UP);
                   amounts.add(amount); sum=sum.add(amount); }
        }
        return amounts;
    }

    private List<DisbursementTranche> generateTranches(Application app, BigDecimal approved, List<MilestoneTemplate> templates) {
        List<BigDecimal> percentages=templates.stream().map(MilestoneTemplate::getTranchePercentage).toList();
        List<BigDecimal> amounts=calculateTrancheAmounts(approved, percentages);
        List<DisbursementTranche> out=new ArrayList<>();
        for(int i=0;i<amounts.size();i++) out.add(DisbursementTranche.builder().application(app).sequence(i+1)
                .amount(amounts.get(i)).status(DisbursementTranche.Status.PENDING)
                .scheduledAt(Instant.now()).build());
        return out;
    }

    @Transactional
    public DisbursementTranche release(UUID trancheId, String treasuryReference, ActorContext actor) {
        if(!actor.hasRole("FINANCE_APPROVER"))throw new AccessDeniedException("Only finance approvers may release tranches");
        DisbursementTranche t=trancheRepository.findById(trancheId).orElseThrow(() -> new ResourceNotFoundException("Tranche not found"));
        if(t.getStatus()!=DisbursementTranche.Status.PENDING)throw new IllegalStateException("Tranche is not pending");
        if(treasuryReference==null||treasuryReference.isBlank())throw new IllegalArgumentException("Treasury reference is required");
        t.setStatus(DisbursementTranche.Status.RELEASED); t.setTreasuryReference(treasuryReference.trim());
        t.setReleasedAt(Instant.now()); t.setReleasedBy(actor.userId());
        return trancheRepository.save(t);
    }

    @Transactional
    public PaymentRecord confirmPayment(UUID trancheId, String treasuryReference, ActorContext actor) {
        if(!actor.hasRole("FINANCE_APPROVER"))throw new AccessDeniedException("Only finance approvers may confirm payments");
        DisbursementTranche t=trancheRepository.findById(trancheId).orElseThrow(() -> new ResourceNotFoundException("Tranche not found"));
        if(t.getStatus()!=DisbursementTranche.Status.RELEASED)throw new IllegalStateException("Release the tranche before confirming payment");
        if(treasuryReference==null||treasuryReference.isBlank())throw new IllegalArgumentException("Treasury reference is required");
        t.setTreasuryReference(treasuryReference.trim()); t.setStatus(DisbursementTranche.Status.PAID); t.setPaidAt(Instant.now()); t.setPaidBy(actor.userId());
        trancheRepository.save(t);
        PaymentRecord record=paymentRepository.findByTrancheId(trancheId).orElseGet(() -> PaymentRecord.builder().tranche(t).application(t.getApplication()).build());
        record.setAmount(t.getAmount());record.setTreasuryReference(treasuryReference.trim());record.setPaidAt(Instant.now());record.setEnteredBy(actor.userId());
        record=paymentRepository.save(record);
        notifications.notifyUser(t.getApplication().getBeneficiary().getUser()==null?null:t.getApplication().getBeneficiary().getUser().getId(),
                "PAYMENT_CONFIRMED","Payment confirmed","Tranche "+t.getSequence()+" has been paid","/portal/disbursements");
        return record;
    }

    @Transactional(readOnly=true)
    public List<DisbursementTranche> schedule(UUID applicationId, ActorContext actor) {
        Application app=applicationRepository.findById(applicationId).orElseThrow(() -> new ResourceNotFoundException("Application not found"));
        return trancheRepository.findByApplicationIdOrderBySequenceAsc(applicationId);
    }
}
