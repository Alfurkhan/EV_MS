package com.zukunftai.evidyalaya.model;

import lombok.Builder;
import lombok.Data;

@Data
@Builder
public class FacultyTeachingAssignmentResponse {
    private Long academicYearId;
    private String academicYearName;
    private Long gradeId;
    private String gradeName;
    private Long sectionId;
    private String sectionName;
    private Long subjectId;
    private String subjectName;
    private String subjectCode;
}
