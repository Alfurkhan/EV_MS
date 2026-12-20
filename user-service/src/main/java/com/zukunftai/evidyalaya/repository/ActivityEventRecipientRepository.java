package com.zukunftai.evidyalaya.repository;

import com.zukunftai.evidyalaya.database.ActivityEventRecipient;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ActivityEventRecipientRepository extends JpaRepository<ActivityEventRecipient, Long> {
    Page<ActivityEventRecipient> findByUser_IdOrderByEvent_OccurredAtDesc(Long userId, Pageable pageable);
}
