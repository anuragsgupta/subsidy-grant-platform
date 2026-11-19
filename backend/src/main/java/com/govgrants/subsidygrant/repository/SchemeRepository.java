package com.govgrants.subsidygrant.repository;

import com.govgrants.subsidygrant.entity.Scheme;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;
import com.govgrants.subsidygrant.enums.SchemeStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

@Repository
public interface SchemeRepository extends JpaRepository<Scheme, UUID> {

    Optional<Scheme> findByCode(String code);
    Page<Scheme> findByStatus(SchemeStatus status, Pageable pageable);

    boolean existsByCode(String code);
}
