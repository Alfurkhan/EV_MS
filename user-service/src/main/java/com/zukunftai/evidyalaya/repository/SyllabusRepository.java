package com.zukunftai.evidyalaya.repository;

import com.zukunftai.evidyalaya.database.Syllabus;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.List;

public interface SyllabusRepository extends JpaRepository<Syllabus, Long> {
    @EntityGraph(attributePaths = {"academicYear", "grade", "section", "subject"})
    List<Syllabus> findByAcademicYearIdAndGradeIdAndSubjectIdOrderByUpdatedAtDesc(
            Long academicYearId, Long gradeId, Long subjectId);

    @EntityGraph(attributePaths = {"academicYear", "grade", "section", "subject", "faculty"})
    List<Syllabus> findAllByOrderByIdAsc();

    boolean existsBySourcePath(String sourcePath);

    Optional<Syllabus> findByIdAndFacultyId(Long id, Long facultyId);

    @EntityGraph(attributePaths = {"academicYear", "grade", "section", "subject"})
    Optional<Syllabus> findByAcademicYearIdAndGradeIdAndSectionIdAndSubjectIdAndFacultyId(
            Long academicYearId, Long gradeId, Long sectionId, Long subjectId, Long facultyId);
}
