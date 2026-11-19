package com.govgrants.subsidygrant.scheme.service;

import com.govgrants.subsidygrant.common.exception.BusinessRuleException;
import com.govgrants.subsidygrant.common.exception.DuplicateResourceException;
import com.govgrants.subsidygrant.common.exception.ResourceInUseException;
import com.govgrants.subsidygrant.common.exception.ResourceNotFoundException;
import com.govgrants.subsidygrant.entity.Scheme;
import com.govgrants.subsidygrant.enums.SchemeStatus;
import com.govgrants.subsidygrant.repository.ApplicationRepository;
import com.govgrants.subsidygrant.repository.SchemeRepository;
import com.govgrants.subsidygrant.scheme.api.CreateSchemeRequest;
import com.govgrants.subsidygrant.scheme.api.SchemeResponse;
import com.govgrants.subsidygrant.scheme.api.SchemeSummaryResponse;
import com.govgrants.subsidygrant.scheme.api.UpdateSchemeRequest;
import com.govgrants.subsidygrant.scheme.api.SchemeCriterionRequest;
import com.govgrants.subsidygrant.scheme.api.SchemeCriterionResponse;
import com.govgrants.subsidygrant.scheme.domain.SchemeCriterion;
import com.govgrants.subsidygrant.scheme.repository.SchemeCriterionRepository;
import com.govgrants.subsidygrant.scheme.mapper.SchemeMapper;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;
import java.util.List;

@Service
@Transactional
public class SchemeService {

    private final SchemeRepository schemeRepository;
    private final ApplicationRepository applicationRepository;
    private final SchemeMapper schemeMapper;
    private final SchemeCriterionRepository criterionRepository;

    public SchemeService(SchemeRepository schemeRepository,
                         ApplicationRepository applicationRepository,
                         SchemeMapper schemeMapper,
                         SchemeCriterionRepository criterionRepository) {
        this.schemeRepository = schemeRepository;
        this.applicationRepository = applicationRepository;
        this.schemeMapper = schemeMapper;
        this.criterionRepository = criterionRepository;
    }

    @Transactional(readOnly = true)
    public List<SchemeCriterionResponse> listCriteria(UUID schemeId) {
        if (!schemeRepository.existsById(schemeId)) {
            throw new ResourceNotFoundException("Scheme not found: " + schemeId);
        }
        return criterionRepository.findBySchemeIdOrderByCreatedAtAsc(schemeId).stream()
                .map(this::toCriterionResponse).toList();
    }

    public SchemeCriterionResponse addCriterion(UUID schemeId, SchemeCriterionRequest request) {
        Scheme scheme = schemeRepository.findById(schemeId)
                .orElseThrow(() -> new ResourceNotFoundException("Scheme not found: " + schemeId));
        if (scheme.getStatus() != SchemeStatus.DRAFT) {
            throw new BusinessRuleException("SCHEME_LOCKED", "Eligibility rules can only be changed on draft schemes");
        }
        if (criterionRepository.countBySchemeId(schemeId) >= 20) {
            throw new BusinessRuleException("CRITERION_LIMIT_REACHED", "A scheme may have at most 20 criteria");
        }
        SchemeCriterion criterion = SchemeCriterion.builder().scheme(scheme).attribute(request.getAttribute())
                .operator(request.getOperator()).threshold(request.getThreshold()).weight(request.getWeight())
                .mandatory(request.isMandatory()).description(request.getDescription()).build();
        return toCriterionResponse(criterionRepository.save(criterion));
    }

    public void deleteCriterion(UUID schemeId, UUID criterionId) {
        Scheme scheme = schemeRepository.findById(schemeId)
                .orElseThrow(() -> new ResourceNotFoundException("Scheme not found: " + schemeId));
        if (scheme.getStatus() != SchemeStatus.DRAFT) {
            throw new BusinessRuleException("SCHEME_LOCKED", "Eligibility rules can only be changed on draft schemes");
        }
        SchemeCriterion criterion = criterionRepository.findById(criterionId)
                .orElseThrow(() -> new ResourceNotFoundException("Criterion not found: " + criterionId));
        if (!criterion.getScheme().getId().equals(schemeId)) {
            throw new ResourceNotFoundException("Criterion not found: " + criterionId);
        }
        criterionRepository.delete(criterion);
    }

    private SchemeCriterionResponse toCriterionResponse(SchemeCriterion c) {
        return SchemeCriterionResponse.builder().id(c.getId()).attribute(c.getAttribute()).operator(c.getOperator())
                .threshold(c.getThreshold()).weight(c.getWeight()).mandatory(c.isMandatory())
                .description(c.getDescription()).build();
    }

    public SchemeResponse createScheme(CreateSchemeRequest request) {
        if (schemeRepository.existsByCode(request.getCode())) {
            throw new DuplicateResourceException("Scheme code already exists: " + request.getCode());
        }
        if (request.getStartDate().isAfter(request.getEndDate())) {
            throw new BusinessRuleException("INVALID_DATE_RANGE", "Start date must not be after end date");
        }
        if (request.getMaxGrantAmount().compareTo(request.getMinGrantAmount()) < 0) {
            throw new BusinessRuleException("INVALID_AMOUNT_RANGE", "Maximum grant amount must be >= minimum grant amount");
        }
        Scheme scheme = new Scheme();
        scheme.setName(request.getName());
        scheme.setCode(request.getCode());
        scheme.setDescription(request.getDescription());
        scheme.setStartDate(request.getStartDate());
        scheme.setEndDate(request.getEndDate());
        scheme.setMinGrantAmount(request.getMinGrantAmount());
        scheme.setMaxGrantAmount(request.getMaxGrantAmount());
        scheme.setStatus(request.getStatus() != null ? request.getStatus() : SchemeStatus.DRAFT);
        return schemeMapper.toResponse(schemeRepository.save(scheme));
    }

    @Transactional(readOnly = true)
    public Page<SchemeSummaryResponse> listSchemes(Pageable pageable) {
        return schemeRepository.findAll(pageable).map(schemeMapper::toSummaryResponse);
    }

    @Transactional(readOnly = true)
    public Page<SchemeSummaryResponse> listSchemes(SchemeStatus status, Pageable pageable) {
        Page<Scheme> schemes = status == null ? schemeRepository.findAll(pageable)
                : schemeRepository.findByStatus(status, pageable);
        return schemes.map(schemeMapper::toSummaryResponse);
    }

    @Transactional(readOnly = true)
    public SchemeResponse getById(UUID id) {
        return schemeMapper.toResponse(schemeRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Scheme not found: " + id)));
    }

    @Transactional(readOnly = true)
    public SchemeResponse getByCode(String code) {
        return schemeMapper.toResponse(schemeRepository.findByCode(code)
                .orElseThrow(() -> new ResourceNotFoundException("Scheme not found with code: " + code)));
    }

    public SchemeResponse updateScheme(UUID id, UpdateSchemeRequest request) {
        Scheme scheme = schemeRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Scheme not found: " + id));
        if (request.getStartDate().isAfter(request.getEndDate())) {
            throw new BusinessRuleException("INVALID_DATE_RANGE", "Start date must not be after end date");
        }
        if (request.getMaxGrantAmount().compareTo(request.getMinGrantAmount()) < 0) {
            throw new BusinessRuleException("INVALID_AMOUNT_RANGE", "Maximum grant amount must be >= minimum grant amount");
        }
        scheme.setName(request.getName());
        scheme.setDescription(request.getDescription());
        scheme.setStartDate(request.getStartDate());
        scheme.setEndDate(request.getEndDate());
        scheme.setMinGrantAmount(request.getMinGrantAmount());
        scheme.setMaxGrantAmount(request.getMaxGrantAmount());
        return schemeMapper.toResponse(schemeRepository.save(scheme));
    }

    public SchemeResponse updateStatus(UUID id, SchemeStatus status) {
        Scheme scheme = schemeRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Scheme not found: " + id));
        scheme.setStatus(status);
        return schemeMapper.toResponse(schemeRepository.save(scheme));
    }

    public void deleteScheme(UUID id) {
        Scheme scheme = schemeRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Scheme not found: " + id));
        if (applicationRepository.existsBySchemeId(id)) {
            throw new ResourceInUseException("Scheme has associated applications and cannot be deleted");
        }
        schemeRepository.delete(scheme);
    }
}
