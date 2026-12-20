package com.zukunftai.evidyalaya.repository;

import com.zukunftai.evidyalaya.database.ActivityEventRecipient;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface ActivityEventRecipientRepository extends JpaRepository<ActivityEventRecipient, Long> {
    @Query("""
            SELECT recipient
            FROM ActivityEventRecipient recipient
            JOIN FETCH recipient.event
            WHERE recipient.user.id = :userId
            ORDER BY recipient.event.occurredAt DESC
            """)
    List<ActivityEventRecipient> findRecentByUserId(@Param("userId") Long userId, Pageable pageable);
}
