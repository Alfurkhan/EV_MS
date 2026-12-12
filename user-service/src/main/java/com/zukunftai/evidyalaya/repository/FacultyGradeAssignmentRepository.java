package com.zukunftai.evidyalaya.repository;

import com.zukunftai.evidyalaya.database.AcademicYear;
import com.zukunftai.evidyalaya.database.FacultyGradeAssignment;
import com.zukunftai.evidyalaya.database.User;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface FacultyGradeAssignmentRepository extends JpaRepository<FacultyGradeAssignment, Long> {
    List<FacultyGradeAssignment> findByAcademicYearAndGradeAndSubject(
            AcademicYear academicYear, com.zukunftai.evidyalaya.database.Grade grade,
            com.zukunftai.evidyalaya.database.Subject subject);

    boolean existsByFaculty_IdAndAcademicYear_IdAndGrade_IdAndSubject_IdAndSection_Id(
            Long facultyId, Long academicYearId, Long gradeId, Long subjectId, Long sectionId);
    @EntityGraph(attributePaths = {"faculty", "academicYear", "grade", "subject", "section"})
    List<FacultyGradeAssignment> findAllByOrderByAcademicYearNameAscGradeNameAscSubjectNameAscSectionNameAsc();

    @EntityGraph(attributePaths = {"faculty", "academicYear", "grade", "subject", "section"})
    List<FacultyGradeAssignment> findByFacultyAndAcademicYearOrderBySubjectNameAscGradeNameAscSectionNameAsc(
            User faculty, AcademicYear academicYear);

    boolean existsByFacultyAndAcademicYearAndGradeAndSubjectAndSection(
            User faculty, AcademicYear academicYear, com.zukunftai.evidyalaya.database.Grade grade,
            com.zukunftai.evidyalaya.database.Subject subject, com.zukunftai.evidyalaya.database.Section section);

    boolean existsByFaculty(com.zukunftai.evidyalaya.database.User faculty);
    boolean existsByFacultyAndSubject(User faculty, com.zukunftai.evidyalaya.database.Subject subject);
    boolean existsByGradeAndSubject(com.zukunftai.evidyalaya.database.Grade grade, com.zukunftai.evidyalaya.database.Subject subject);
    boolean existsBySubject(com.zukunftai.evidyalaya.database.Subject subject);
    boolean existsByGrade(com.zukunftai.evidyalaya.database.Grade grade);
    boolean existsByAcademicYear(com.zukunftai.evidyalaya.database.AcademicYear academicYear);
    List<FacultyGradeAssignment> findByFacultyAndAcademicYearAndGradeAndSubject(User faculty, AcademicYear academicYear, com.zukunftai.evidyalaya.database.Grade grade, com.zukunftai.evidyalaya.database.Subject subject);
    List<FacultyGradeAssignment> findByFacultyAndSubject(User faculty, com.zukunftai.evidyalaya.database.Subject subject);
    List<FacultyGradeAssignment> findByGradeAndSubject(com.zukunftai.evidyalaya.database.Grade grade, com.zukunftai.evidyalaya.database.Subject subject);
}
