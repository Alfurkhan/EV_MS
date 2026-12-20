package com.zukunftai.evidyalaya.model;

import java.time.Instant;
import java.util.List;

public record SubjectCreationRequestResponse(
        Long id,
        Long facultyId,
        String facultyName,
        String facultyEmail,
        Long academicYearId,
        String academicYearName,
        String name,
        String code,
        String description,
        String status,
        Long subjectId,
        String subjectName,
        String rejectionReason,
        Instant createdAt,
        Instant reviewedAt,
        List<Assignment> gradeAssignments
) {
    public record Assignment(Long gradeId, String gradeName, Long sectionId, String sectionName) {}
}
