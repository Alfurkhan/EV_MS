package com.zukunftai.evidyalaya.controller;

import com.zukunftai.evidyalaya.database.AcademicYear;
import com.zukunftai.evidyalaya.database.Grade;
import com.zukunftai.evidyalaya.database.Section;
import com.zukunftai.evidyalaya.database.StudentEnrollment;
import com.zukunftai.evidyalaya.database.Timetable;
import com.zukunftai.evidyalaya.database.TimetableStatus;
import com.zukunftai.evidyalaya.database.User;
import com.zukunftai.evidyalaya.repository.AcademicYearRepository;
import com.zukunftai.evidyalaya.repository.StudentEnrollmentRepository;
import com.zukunftai.evidyalaya.repository.TimetableRepository;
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
    @Mock private StudentEnrollmentRepository enrollmentRepository;
    @Mock private TimetableRepository timetableRepository;

    @InjectMocks
    private FacultyStudentsController controller;

    @Test
    void returnsGradesAuthorizedByApprovedActiveTimetableAssignments() {
        AcademicYear year = year(8L);
        User faculty = User.builder().id(10L).username("faculty").build();
        Grade grade = grade(41L, year, "Grade 10", true);
        Timetable assignment = timetable(faculty, year, grade, 39L, "A", true);

        when(academicYearRepository.findById(8L)).thenReturn(Optional.of(year));
        when(userService.getPrincipal()).thenReturn(faculty);
        when(timetableRepository.findByFacultyAndStatusAndActiveTrue(faculty, TimetableStatus.APPROVED))
                .thenReturn(List.of(assignment, assignment));

        var result = controller.getMyStudentGrades(8L);

        assertEquals(1, result.size());
        assertEquals(41L, result.get(0).gradeId());
        assertEquals("Grade 10", result.get(0).gradeName());
        verify(timetableRepository).findByFacultyAndStatusAndActiveTrue(faculty, TimetableStatus.APPROVED);
    }

    @Test
    void excludesGradesOutsideActiveAcademicYearOrWithInactiveGradeOrSection() {
        AcademicYear year = year(8L);
        AcademicYear previousYear = year(7L);
        User faculty = User.builder().id(10L).username("faculty").build();

        Grade authorized = grade(41L, year, "Grade 10", true);
        Grade wrongYear = grade(42L, previousYear, "Grade 9", true);
        Grade inactiveGrade = grade(43L, year, "Grade 8", false);

        Timetable activeAssignment = timetable(faculty, year, authorized, 39L, "A", true);
        Timetable previousYearAssignment = timetable(faculty, previousYear, wrongYear, 40L, "A", true);
        Timetable inactiveGradeAssignment = timetable(faculty, year, inactiveGrade, 41L, "A", true);
        Timetable inactiveSectionAssignment = timetable(faculty, year, grade(44L, year, "Grade 7", true), 42L, "A", false);

        when(academicYearRepository.findById(8L)).thenReturn(Optional.of(year));
        when(userService.getPrincipal()).thenReturn(faculty);
        when(timetableRepository.findByFacultyAndStatusAndActiveTrue(faculty, TimetableStatus.APPROVED))
                .thenReturn(List.of(activeAssignment, previousYearAssignment, inactiveGradeAssignment, inactiveSectionAssignment));

        var result = controller.getMyStudentGrades(8L);

        assertEquals(1, result.size());
        assertEquals(41L, result.get(0).gradeId());
    }

    @Test
    void rejectsGradeOutsideFacultyTimetableAssignments() {
        AcademicYear year = year(8L);
        User faculty = User.builder().id(10L).username("faculty").build();
        Grade authorized = grade(41L, year, "Grade 10", true);
        when(academicYearRepository.findById(8L)).thenReturn(Optional.of(year));
        when(userService.getPrincipal()).thenReturn(faculty);
        when(timetableRepository.findByFacultyAndStatusAndActiveTrue(faculty, TimetableStatus.APPROVED))
                .thenReturn(List.of(timetable(faculty, year, authorized, 39L, "A", true)));

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> controller.getMyStudents(8L, 99L, null));

        assertEquals(HttpStatus.FORBIDDEN, exception.getStatusCode());
        verifyNoInteractions(enrollmentRepository);
    }

    @Test
    void returnsEnrollmentsAcrossAllAuthorizedGrades() {
        AcademicYear year = year(8L);
        User faculty = User.builder().id(10L).username("faculty").build();
        User studentOne = User.builder().id(20L).fullName("Student One").email("student@example.com").build();
        User studentTwo = User.builder().id(21L).fullName("Student Two").email("student2@example.com").build();
        Grade gradeOne = grade(41L, year, "Grade 10", true);
        Grade gradeTwo = grade(42L, year, "Grade 9", true);
        StudentEnrollment first = enrollment(1L, studentOne, year, gradeOne, 39L, "A");
        StudentEnrollment second = enrollment(2L, studentTwo, year, gradeTwo, 40L, "B");

        when(academicYearRepository.findById(8L)).thenReturn(Optional.of(year));
        when(userService.getPrincipal()).thenReturn(faculty);
        when(timetableRepository.findByFacultyAndStatusAndActiveTrue(faculty, TimetableStatus.APPROVED))
                .thenReturn(List.of(
                        timetable(faculty, year, gradeOne, 39L, "A", true),
                        timetable(faculty, year, gradeTwo, 40L, "B", true)
                ));
        when(enrollmentRepository.findByAcademicYearAndGradeAndActiveTrue(year, gradeOne)).thenReturn(List.of(first));
        when(enrollmentRepository.findByAcademicYearAndGradeAndActiveTrue(year, gradeTwo)).thenReturn(List.of(second));

        var result = controller.getMyStudents(8L, null, null);

        assertEquals(2, result.size());
        assertEquals(List.of(20L, 21L), result.stream().map(item -> item.getStudentId()).toList());
        assertEquals(List.of(41L, 42L), result.stream().map(item -> item.getGradeId()).toList());
        verify(enrollmentRepository).findByAcademicYearAndGradeAndActiveTrue(year, gradeOne);
        verify(enrollmentRepository).findByAcademicYearAndGradeAndActiveTrue(year, gradeTwo);
    }

    private AcademicYear year(Long id) {
        return AcademicYear.builder().id(id).name("2026-2027").active(true).build();
    }

    private Grade grade(Long id, AcademicYear year, String name, boolean active) {
        return Grade.builder().id(id).academicYear(year).name(name).active(active).build();
    }

    private Timetable timetable(User faculty, AcademicYear year, Grade grade,
                                Long sectionId, String sectionName, boolean sectionActive) {
        Section section = Section.builder().id(sectionId).grade(grade)
                .name(sectionName).active(sectionActive).build();
        return Timetable.builder().academicYear(year).grade(grade).section(section)
                .faculty(faculty).status(TimetableStatus.APPROVED).active(true).build();
    }

    private StudentEnrollment enrollment(Long id, User student, AcademicYear year,
                                         Grade grade, Long sectionId, String sectionName) {
        Section section = Section.builder().id(sectionId).grade(grade).name(sectionName).active(true).build();
        return StudentEnrollment.builder().id(id).student(student).academicYear(year)
                .grade(grade).section(section).active(true).build();
    }
}
