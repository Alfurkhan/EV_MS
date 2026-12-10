package com.zukunftai.evidyalaya.model;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import java.util.List;

public record FacultyGradeAssignmentRequest(
        @NotNull Long academicYearId,
        @NotNull Long facultyId,
        @NotNull Long gradeId,
        @NotNull Long subjectId,
        @NotEmpty List<@NotNull Long> sectionIds
) {}
