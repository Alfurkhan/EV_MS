package com.zukunftai.evidyalaya.model;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import java.util.List;

public record FacultyGradeAssignmentGroupUpdateRequest(
        @NotNull Long sourceAcademicYearId,
        @NotNull Long sourceFacultyId,
        @NotNull Long sourceGradeId,
        @NotNull Long sourceSubjectId,
        @NotNull Long academicYearId,
        @NotNull Long facultyId,
        @NotNull Long gradeId,
        @NotNull Long subjectId,
        @NotEmpty List<@NotNull Long> sectionIds
) {}
