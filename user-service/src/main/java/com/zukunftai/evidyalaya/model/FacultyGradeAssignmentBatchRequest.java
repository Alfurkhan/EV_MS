package com.zukunftai.evidyalaya.model;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import java.util.List;

public record FacultyGradeAssignmentBatchRequest(
        @NotNull Long academicYearId,
        @NotNull Long facultyId,
        @NotNull Long subjectId,
        @NotEmpty List<@Valid GradeSections> gradeAssignments
) {
    public record GradeSections(
            @NotNull Long gradeId,
            @NotEmpty List<@NotNull Long> sectionIds
    ) {}
}
