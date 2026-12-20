package com.zukunftai.evidyalaya.model;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;

public record SubjectCreationRequestCreate(
        @NotBlank @Size(max = 150) String name,
        @NotBlank @Size(max = 50) String code,
        @Size(max = 500) String description,
        @NotEmpty List<@Valid GradeSections> gradeAssignments
) {
    public record GradeSections(
            @NotNull Long gradeId,
            @NotEmpty List<@NotNull Long> sectionIds
    ) {}
}
