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
@Table(name = "learning_resource", indexes = {
        @Index(name = "idx_learning_resource_syllabus_unit", columnList = "syllabus_id, unit_key, status"),
        @Index(name = "idx_learning_resource_faculty", columnList = "faculty_id, created_at"),
        @Index(name = "idx_learning_resource_status", columnList = "status, published_at")
})
public class LearningResource {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "syllabus_id", nullable = false)
    private Syllabus syllabus;

    /*
     * The topic row may be recreated when faculty replaces an uploaded syllabus.
     * unitKey and unitTitle preserve the resource's logical unit association in that case.
     */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "syllabus_topic_id")
    private SyllabusTopic syllabusTopic;

    @Column(name = "unit_key", nullable = false, length = 1000)
    private String unitKey;

    @Column(name = "unit_title", nullable = false, length = 1000)
    private String unitTitle;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "faculty_id", nullable = false)
    private User faculty;

    @Column(nullable = false, length = 200)
    private String title;

    @Column(length = 2000)
    private String description;

    @Column(name = "resource_type", nullable = false, length = 20)
    private String resourceType;

    @Column(nullable = false, length = 20)
    private String status;

    @Column(name = "file_path", length = 500, unique = true)
    private String filePath;

    @Column(name = "original_file_name", length = 255)
    private String originalFileName;

    @Column(name = "content_type", length = 150)
    private String contentType;

    @Column(name = "file_size")
    private Long fileSize;

    @Column(name = "external_url", length = 2000)
    private String externalUrl;

    @Column(name = "published_at")
    private Instant publishedAt;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "published_by")
    private User publishedBy;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;
}
