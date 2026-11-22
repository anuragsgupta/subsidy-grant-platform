package com.govgrants.subsidygrant.compliance.service;

import com.govgrants.subsidygrant.compliance.domain.*;
import com.govgrants.subsidygrant.compliance.repository.*;
import com.govgrants.subsidygrant.common.domain.ActorContext;
import com.govgrants.subsidygrant.common.exception.AccessDeniedException;
import com.govgrants.subsidygrant.common.exception.ResourceNotFoundException;
import com.govgrants.subsidygrant.notification.service.NotificationService;
import com.govgrants.subsidygrant.storage.domain.StoredFile;
import com.govgrants.subsidygrant.storage.service.StorageService;
import lombok.RequiredArgsConstructor;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class ComplianceService {
    private final ComplianceMilestoneRepository milestoneRepository;
    private final ComplianceFlagRepository flagRepository;
    private final StorageService storageService;
    private final NotificationService notifications;

    @Transactional
    public ComplianceMilestone submitEvidence(UUID milestoneId, MultipartFile file, ActorContext actor) {
        ComplianceMilestone m=milestoneRepository.findById(milestoneId).orElseThrow(() -> new ResourceNotFoundException("Milestone not found"));
        if(!actor.hasRole("BENEFICIARY"))throw new AccessDeniedException("Only beneficiaries may submit evidence");
        StoredFile stored=storageService.store(file, StorageService.DOCUMENTS, "compliance-evidence", actor.userId());
        m.setEvidenceFile(stored); m.setSubmittedAt(Instant.now()); m.setStatus(ComplianceMilestone.Status.SUBMITTED); m.setRejectionReason(null);
        milestoneRepository.save(m);
        notifications.notifyRole("DISTRICT_OFFICER", m.getApplication().getRegionId(), "COMPLIANCE_EVIDENCE",
                "Evidence submitted", "Evidence submitted for "+m.getApplication().getReferenceNo(), "/district/compliance");
        return m;
    }

    @Transactional
    public ComplianceMilestone review(UUID milestoneId, boolean verified, String reason, ActorContext actor) {
        if(!actor.hasRole("DISTRICT_OFFICER"))throw new AccessDeniedException("Only district officers may review evidence");
        ComplianceMilestone m=milestoneRepository.findById(milestoneId).orElseThrow(() -> new ResourceNotFoundException("Milestone not found"));
        if(m.getApplication().getRegionId()==null || !actor.regionIds().contains(m.getApplication().getRegionId()))
            throw new AccessDeniedException("Milestone belongs outside your region");
        if(m.getStatus()!=ComplianceMilestone.Status.SUBMITTED)throw new IllegalStateException("Milestone evidence has not been submitted");
        if(verified){m.setStatus(ComplianceMilestone.Status.VERIFIED);m.setVerifiedAt(Instant.now());m.setVerifiedBy(actor.userId());m.setRejectionReason(null);}
        else{if(reason==null||reason.isBlank())throw new IllegalArgumentException("Rejection reason is required");m.setStatus(ComplianceMilestone.Status.REJECTED);m.setRejectionReason(reason.trim());}
        milestoneRepository.save(m);
        return m;
    }

    @Scheduled(cron="${compliance.overdue-cron:0 0 1 * * *}")
    public void scheduledOverdueCheck(){ runOverdueCheck(Instant.now()); }

    /** Public and idempotent: rerunning the same UTC day does not create duplicate overdue flags. */
    @Transactional
    public int runOverdueCheck(Instant now) {
        Instant start=LocalDate.ofInstant(now, ZoneOffset.UTC).atStartOfDay().toInstant(ZoneOffset.UTC);
        Instant end=start.plus(1,ChronoUnit.DAYS);
        int opened=0;
        for(ComplianceMilestone m:milestoneRepository.findByStatusInAndDueAtBefore(
                List.of(ComplianceMilestone.Status.PENDING,ComplianceMilestone.Status.SUBMITTED,ComplianceMilestone.Status.REJECTED),now)){
            m.setStatus(ComplianceMilestone.Status.OVERDUE); milestoneRepository.save(m);
            if(!flagRepository.existsByMilestoneIdAndFlagTypeAndOpenedAtBetween(m.getId(),ComplianceFlag.Type.OVERDUE,start,end)){
                ComplianceFlag flag=ComplianceFlag.builder().application(m.getApplication()).milestone(m)
                        .flagType(ComplianceFlag.Type.OVERDUE).status(ComplianceFlag.Status.OPEN)
                        .reason("Compliance milestone is overdue: "+m.getName())
                        .originalDueAt(m.getDueAt()).openedAt(now).build();
                flagRepository.save(flag); opened++;
                notifications.notifyRoleOnce("COMPLIANCE-OVERDUE-"+m.getId()+"-"+start,
                        "DISTRICT_OFFICER",m.getApplication().getRegionId(),"COMPLIANCE_OVERDUE",
                        "Compliance milestone overdue","Milestone "+m.getName()+" is overdue","/district/compliance");
                notifications.notifyUserOnce("COMPLIANCE-OVERDUE-BEN-"+m.getId()+"-"+start,
                        m.getApplication().getBeneficiary().getUser()==null?null:m.getApplication().getBeneficiary().getUser().getId(),
                        "COMPLIANCE_OVERDUE","Compliance milestone overdue","Milestone "+m.getName()+" is overdue","/portal/compliance");
            }
        }
        return opened;
    }

    @Transactional(readOnly=true)
    public List<ComplianceMilestone> milestones(UUID applicationId){return milestoneRepository.findByApplicationIdOrderBySequenceAsc(applicationId);}

    @Transactional(readOnly=true)
    public List<ComplianceFlag> openFlags(){return flagRepository.findByStatus(ComplianceFlag.Status.OPEN);}

    @Transactional
    public ComplianceFlag extend(UUID flagId, Instant newDueAt, ActorContext actor){
        requireAdmin(actor); ComplianceFlag f=flag(flagId); if(newDueAt==null||!newDueAt.isAfter(Instant.now()))throw new IllegalArgumentException("New deadline must be in the future");
        f.setFlagType(ComplianceFlag.Type.EXTENDED);f.setExtendedDueAt(newDueAt);f.setStatus(ComplianceFlag.Status.RESOLVED);f.setResolvedAt(Instant.now());f.setActionBy(actor.userId());
        if(f.getMilestone()!=null){f.getMilestone().setDueAt(newDueAt);f.getMilestone().setStatus(ComplianceMilestone.Status.PENDING);milestoneRepository.save(f.getMilestone());}
        return flagRepository.save(f);
    }

    @Transactional
    public ComplianceFlag suspend(UUID flagId, String reason, ActorContext actor){return action(flagId,reason,actor,ComplianceFlag.Type.SUSPENDED,ComplianceFlag.Status.SUSPENDED);}

    @Transactional
    public ComplianceFlag terminate(UUID flagId, String reason, ActorContext actor){return action(flagId,reason,actor,ComplianceFlag.Type.TERMINATED,ComplianceFlag.Status.TERMINATED);}

    private ComplianceFlag action(UUID flagId,String reason,ActorContext actor,ComplianceFlag.Type type,ComplianceFlag.Status status){
        requireAdmin(actor); ComplianceFlag f=flag(flagId); f.setFlagType(type);f.setStatus(status);f.setReason(reason==null||reason.isBlank()?f.getReason():reason.trim());f.setActionBy(actor.userId());f.setResolvedAt(Instant.now());
        if(type==ComplianceFlag.Type.TERMINATED && f.getApplication()!=null){f.getApplication().setStatus(com.govgrants.subsidygrant.enums.ApplicationStatus.TERMINATED);}
        return flagRepository.save(f);
    }

    private ComplianceFlag flag(UUID id){return flagRepository.findById(id).orElseThrow(() -> new ResourceNotFoundException("Compliance flag not found"));}
    private void requireAdmin(ActorContext actor){if(!actor.hasRole("ADMIN"))throw new AccessDeniedException("Only admins may act on compliance flags");}
}
