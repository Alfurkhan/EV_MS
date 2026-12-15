package com.zukunftai.evidyalaya.database;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;

@Entity
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Table(name = "syllabus_activity_history", indexes = {
        @Index(name = "idx_syllabus_history_topic", columnList =
                "faculty_id, academic_year_id, grade_id, section_id, subject_id, topic_identity_key, occurred_at"),
        @Index(name = "idx_syllabus_history_faculty_time", columnList = "faculty_id, occurred_at")
})
public class SyllabusActivityHistory {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    // Snapshot identifiers: intentionally not foreign keys so history survives syllabus replacement/deletion.
    @Column(name = "faculty_id", nullable = false)
    private Long facultyId;

    @Column(name = "faculty_name", nullable = false, length = 200)
    private String facultyName;

    @Column(name = "syllabus_id", nullable = false)
    private Long syllabusId;

    @Column(name = "topic_id", nullable = false)
    private Long topicId;

    @Column(name = "academic_year_id", nullable = false)
    private Long academicYearId;

    @Column(name = "academic_year_name", nullable = false, length = 20)
    private String academicYearName;

    @Column(name = "grade_id", nullable = false)
    private Long gradeId;

    @Column(name = "grade_name", nullable = false, length = 50)
    private String gradeName;

    @Column(name = "section_id", nullable = false)
    private Long sectionId;

    @Column(name = "section_name", nullable = false, length = 50)
    private String sectionName;

    @Column(name = "subject_id", nullable = false)
    private Long subjectId;

    @Column(name = "subject_name", nullable = false, length = 150)
    private String subjectName;

    @Column(name = "topic_identity_key", nullable = false, length = 64)
    private String topicIdentityKey;

    @Column(name = "unit_title", length = 1000)
    private String unitTitle;

    @Column(name = "topic_title", nullable = false, length = 1000)
    private String topicTitle;

    @Column(name = "topic_numbering", length = 50)
    private String topicNumbering;

    @Column(name = "topic_node_type", nullable = false, length = 20)
    private String topicNodeType;

    @Column(name = "action_type", nullable = false, length = 30)
    private String actionType;

    @Column(name = "previous_completed", nullable = false)
    private boolean previousCompleted;

    @Column(name = "new_completed", nullable = false)
    private boolean newCompleted;

    @Column(name = "previous_remarks", columnDefinition = "TEXT")
    private String previousRemarks;

    @Column(name = "new_remarks", columnDefinition = "TEXT")
    private String newRemarks;

    @Column(name = "occurred_at", nullable = false)
    private Instant occurredAt;
}
