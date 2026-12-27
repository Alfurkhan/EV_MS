package com.zukunftai.evidyalaya.database;

import jakarta.persistence.*;
import lombok.*;
import java.math.BigDecimal;
import java.time.Instant;

@Entity
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Table(name = "assessment_attempt", uniqueConstraints = @UniqueConstraint(
        name = "uk_assessment_attempt_student", columnNames = {"assessment_id", "student_id"}))
public class AssessmentAttempt {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "assessment_id", nullable = false)
    private Assessment assessment;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "student_id", nullable = false)
    private User student;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 24)
    private AssessmentAttemptStatus status;

    @Column(name = "started_at", nullable = false)
    private Instant startedAt;

    @Column(name = "deadline_at", nullable = false)
    private Instant deadlineAt;

    @Column(name = "submitted_at")
    private Instant submittedAt;

    @Column(name = "score", precision = 8, scale = 2)
    private BigDecimal score;

    @Column(name = "published_score", precision = 8, scale = 2)
    private BigDecimal publishedScore;

    @Column(name = "published_percentage", precision = 6, scale = 2)
    private BigDecimal publishedPercentage;

    @Column(name = "published_grade", length = 40)
    private String publishedGrade;

    @Column(name = "published_gpa", precision = 6, scale = 2)
    private BigDecimal publishedGpa;

    @Column(name = "published_grading_mode", length = 20)
    private String publishedGradingMode;

    @Column(name = "published_grading_scale", columnDefinition = "TEXT")
    private String publishedGradingScale;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;
}
