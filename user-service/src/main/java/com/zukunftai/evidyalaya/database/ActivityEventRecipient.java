package com.zukunftai.evidyalaya.database;

import jakarta.persistence.*;
import lombok.*;

@Entity
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Table(name = "activity_event_recipient",
        uniqueConstraints = @UniqueConstraint(name = "uk_activity_event_recipient", columnNames = {"event_id", "user_id"}),
        indexes = @Index(name = "idx_activity_recipient_user", columnList = "user_id, event_id"))
public class ActivityEventRecipient {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "event_id", nullable = false)
    private ActivityEvent event;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;
}
