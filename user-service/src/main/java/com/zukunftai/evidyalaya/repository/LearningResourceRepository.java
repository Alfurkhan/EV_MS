package com.zukunftai.evidyalaya.repository;

import com.zukunftai.evidyalaya.database.LearningResource;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface LearningResourceRepository extends JpaRepository<LearningResource, Long> {
    @EntityGraph(attributePaths = {"syllabus", "syllabusTopic", "faculty", "publishedBy"})
    List<LearningResource> findBySyllabusIdAndUnitKeyOrderByCreatedAtDesc(Long syllabusId, String unitKey);

    @EntityGraph(attributePaths = {"syllabus", "faculty"})
    List<LearningResource> findBySyllabusAcademicYearIdAndSyllabusGradeIdAndSyllabusSectionIdAndSyllabusSubjectIdAndStatusOrderByPublishedAtDesc(
            Long academicYearId, Long gradeId, Long sectionId, Long subjectId, String status);

    @EntityGraph(attributePaths = {"syllabus", "syllabusTopic", "faculty", "publishedBy"})
    List<LearningResource> findBySyllabusAcademicYearIdAndSyllabusGradeIdAndSyllabusSectionIdAndSyllabusSubjectIdAndUnitKeyOrderByCreatedAtDesc(
            Long academicYearId, Long gradeId, Long sectionId, Long subjectId, String unitKey);

    Optional<LearningResource> findByIdAndFacultyId(Long id, Long facultyId);

    boolean existsByFilePath(String filePath);
}
