package com.zukunftai.evidyalaya.repository;

import com.zukunftai.evidyalaya.database.SyllabusActivityHistory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SyllabusActivityHistoryRepository extends JpaRepository<SyllabusActivityHistory, Long> {
    Page<SyllabusActivityHistory> findByFacultyIdAndAcademicYearIdAndGradeIdAndSectionIdAndSubjectIdAndTopicIdentityKey(
            Long facultyId, Long academicYearId, Long gradeId, Long sectionId, Long subjectId,
            String topicIdentityKey, Pageable pageable);

    Page<SyllabusActivityHistory> findByFacultyIdAndAcademicYearIdAndGradeIdAndSectionIdAndSubjectId(
            Long facultyId, Long academicYearId, Long gradeId, Long sectionId, Long subjectId,
            Pageable pageable);
}
