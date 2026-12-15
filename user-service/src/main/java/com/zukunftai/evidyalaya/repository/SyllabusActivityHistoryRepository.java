package com.zukunftai.evidyalaya.repository;

import com.zukunftai.evidyalaya.database.SyllabusActivityHistory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface SyllabusActivityHistoryRepository extends JpaRepository<SyllabusActivityHistory, Long> {
    Page<SyllabusActivityHistory> findByFacultyIdAndAcademicYearIdAndGradeIdAndSectionIdAndSubjectIdAndTopicIdentityKey(
            Long facultyId, Long academicYearId, Long gradeId, Long sectionId, Long subjectId,
            String topicIdentityKey, Pageable pageable);

    Page<SyllabusActivityHistory> findByFacultyIdAndAcademicYearIdAndGradeIdAndSectionIdAndSubjectId(
            Long facultyId, Long academicYearId, Long gradeId, Long sectionId, Long subjectId,
            Pageable pageable);
    @Query("""
        SELECT h FROM SyllabusActivityHistory h
        WHERE (:academicYearId IS NULL OR h.academicYearId = :academicYearId)
          AND (:gradeId IS NULL OR h.gradeId = :gradeId)
          AND (:sectionId IS NULL OR h.sectionId = :sectionId)
          AND (:subjectId IS NULL OR h.subjectId = :subjectId)
          AND (:facultyId IS NULL OR h.facultyId = :facultyId)
          AND (:actionType IS NULL OR h.actionType = :actionType)
        """)
    Page<SyllabusActivityHistory> findAdminHistory(
            @Param("academicYearId") Long academicYearId,
            @Param("gradeId") Long gradeId,
            @Param("sectionId") Long sectionId,
            @Param("subjectId") Long subjectId,
            @Param("facultyId") Long facultyId,
            @Param("actionType") String actionType,
            Pageable pageable);
}

