package com.zukunftai.evidyalaya.model;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;

import java.util.List;

public record SubjectCreationRequestReview(
        Long subjectId,
        @Size(max = 1000) String rejectionReason,
        @Valid List<SubjectCreationRequestCreate.GradeSections> gradeAssignments
) {}
