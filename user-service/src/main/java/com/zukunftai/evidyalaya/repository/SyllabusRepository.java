package com.zukunftai.evidyalaya.repository;

import com.zukunftai.evidyalaya.database.Syllabus;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface SyllabusRepository extends JpaRepository<Syllabus, Long> {
    @EntityGraph(attributePaths = {"academicYear", "grade", "section", "subject"})
    Optional<Syllabus> findByAcademicYearIdAndGradeIdAndSectionIdAndSubjectIdAndFacultyId(
            Long academicYearId, Long gradeId, Long sectionId, Long subjectId, Long facultyId);
}
