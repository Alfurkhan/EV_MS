package com.zukunftai.evidyalaya.controller;

import com.zukunftai.evidyalaya.database.AcademicYear;
import com.zukunftai.evidyalaya.database.Grade;
import com.zukunftai.evidyalaya.database.Section;
import com.zukunftai.evidyalaya.database.StudentEnrollment;
import com.zukunftai.evidyalaya.database.User;
import com.zukunftai.evidyalaya.repository.AcademicYearRepository;
import com.zukunftai.evidyalaya.repository.GradeRepository;
import com.zukunftai.evidyalaya.repository.StudentEnrollmentRepository;
import com.zukunftai.evidyalaya.service.UserService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class FacultyStudentsControllerTest {

    @Mock private UserService userService;
    @Mock private AcademicYearRepository academicYearRepository;
    @Mock private GradeRepository gradeRepository;
    @Mock private StudentEnrollmentRepository enrollmentRepository;

    @InjectMocks
    private FacultyStudentsController controller;

    @Test
    void returnsGradesAuthorizedThroughFacultySubjectAssignments() {
        AcademicYear year = year();
        User faculty = User.builder().id(10L).username("faculty").build();
        Grade grade = grade(41L, year, "Grade 10");
        when(academicYearRepository.findById(8L)).thenReturn(Optional.of(year));
        when(userService.getPrincipal()).thenReturn(faculty);
        when(gradeRepository.findActiveGradesAssignedToFaculty(year, faculty)).thenReturn(List.of(grade));

        var result = controller.getMyStudentGrades(8L);

        assertEquals(1, result.size());
        assertEquals(41L, result.get(0).gradeId());
        assertEquals("Grade 10", result.get(0).gradeName());
        verify(gradeRepository).findActiveGradesAssignedToFaculty(year, faculty);
    }

    @Test
    void rejectsGradeOutsideFacultySubjectAssignments() {
        AcademicYear year = year();
        User faculty = User.builder().id(10L).username("faculty").build();
        when(academicYearRepository.findById(8L)).thenReturn(Optional.of(year));
        when(userService.getPrincipal()).thenReturn(faculty);
        when(gradeRepository.findActiveGradesAssignedToFaculty(year, faculty)).thenReturn(List.of(grade(41L, year, "Grade 10")));

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> controller.getMyStudents(8L, 99L, null));

        assertEquals(HttpStatus.FORBIDDEN, exception.getStatusCode());
        verifyNoInteractions(enrollmentRepository);
    }

    @Test
    void returnsEnrollmentsAcrossAllAuthorizedGrades() {
        AcademicYear year = year();
        User faculty = User.builder().id(10L).username("faculty").build();
        User studentOne = User.builder().id(20L).fullName("Student One").email("student@example.com").build();
        User studentTwo = User.builder().id(21L).fullName("Student Two").email("student2@example.com").build();
        Grade gradeOne = grade(41L, year, "Grade 10");
        Grade gradeTwo = grade(42L, year, "Grade 9");
        StudentEnrollment first = enrollment(1L, studentOne, year, gradeOne, 39L, "A");
        StudentEnrollment second = enrollment(2L, studentTwo, year, gradeTwo, 40L, "B");

        when(academicYearRepository.findById(8L)).thenReturn(Optional.of(year));
        when(userService.getPrincipal()).thenReturn(faculty);
        when(gradeRepository.findActiveGradesAssignedToFaculty(year, faculty)).thenReturn(List.of(gradeOne, gradeTwo));
        when(enrollmentRepository.findByAcademicYearAndGradeAndActiveTrue(year, gradeOne)).thenReturn(List.of(first));
        when(enrollmentRepository.findByAcademicYearAndGradeAndActiveTrue(year, gradeTwo)).thenReturn(List.of(second));

        var result = controller.getMyStudents(8L, null, null);

        assertEquals(2, result.size());
        assertEquals(List.of(20L, 21L), result.stream().map(item -> item.getStudentId()).toList());
        assertEquals(List.of(41L, 42L), result.stream().map(item -> item.getGradeId()).toList());
        verify(enrollmentRepository).findByAcademicYearAndGradeAndActiveTrue(year, gradeOne);
        verify(enrollmentRepository).findByAcademicYearAndGradeAndActiveTrue(year, gradeTwo);
    }

    private AcademicYear year() {
        return AcademicYear.builder().id(8L).name("2026-2027").active(true).build();
    }

    private Grade grade(Long id, AcademicYear year, String name) {
        return Grade.builder().id(id).academicYear(year).name(name).active(true).build();
    }

    private StudentEnrollment enrollment(Long id, User student, AcademicYear year,
                                         Grade grade, Long sectionId, String sectionName) {
        Section section = Section.builder().id(sectionId).grade(grade).name(sectionName).active(true).build();
        return StudentEnrollment.builder().id(id).student(student).academicYear(year)
                .grade(grade).section(section).active(true).build();
    }
}
