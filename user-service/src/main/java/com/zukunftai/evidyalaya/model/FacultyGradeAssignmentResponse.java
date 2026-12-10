package com.zukunftai.evidyalaya.model;

import lombok.Builder;
import lombok.Data;

@Data
@Builder
public class FacultyGradeAssignmentResponse {
    private Long id;
    private Long academicYearId;
    private String academicYearName;
    private Long facultyId;
    private String facultyName;
    private String facultyEmail;
    private Long gradeId;
    private String gradeName;
    private Long subjectId;
    private String subjectName;
    private String subjectCode;
    private Long sectionId;
    private String sectionName;
}
