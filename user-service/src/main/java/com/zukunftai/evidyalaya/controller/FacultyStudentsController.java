package com.zukunftai.evidyalaya.controller;

import com.zukunftai.evidyalaya.database.AcademicYear;
import com.zukunftai.evidyalaya.database.Grade;
import com.zukunftai.evidyalaya.database.StudentEnrollment;
import com.zukunftai.evidyalaya.database.Timetable;
import com.zukunftai.evidyalaya.database.TimetableStatus;
import com.zukunftai.evidyalaya.model.FacultyStudentResponse;
import com.zukunftai.evidyalaya.repository.AcademicYearRepository;
import com.zukunftai.evidyalaya.repository.StudentEnrollmentRepository;
import com.zukunftai.evidyalaya.repository.TimetableRepository;
import com.zukunftai.evidyalaya.service.UserService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

@RestController
@RequestMapping(path = "/faculty/my-students", produces = "application/json")
@RequiredArgsConstructor
public class FacultyStudentsController {

    private final UserService userService;
    private final AcademicYearRepository academicYearRepository;
    private final StudentEnrollmentRepository enrollmentRepository;
    private final TimetableRepository timetableRepository;

    @GetMapping
    @PreAuthorize("hasRole('FACULTY')")
    public List<FacultyStudentResponse> getMyStudents(
            @RequestParam(required = false) Long academicYearId,
            @RequestParam(required = false) Long gradeId,
            @RequestParam(required = false) Long sectionId
    ) {
        AcademicYear academicYear = resolveAcademicYear(academicYearId);
        List<Grade> authorizedGrades = resolveAuthorizedGrades(academicYear);

        if (gradeId != null && authorizedGrades.stream().noneMatch(g -> g.getId().equals(gradeId))) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You are not assigned to this Grade.");
        }

        return authorizedGrades.stream()
                .filter(g -> gradeId == null || g.getId().equals(gradeId))
                .flatMap(g -> enrollmentRepository
                        .findByAcademicYearAndGradeAndActiveTrue(academicYear, g)
                        .stream())
                .filter(e -> sectionId == null || e.getSection().getId().equals(sectionId))
                .map(this::toResponse)
                .sorted(Comparator.comparing(FacultyStudentResponse::getFullName, Comparator.nullsLast(String.CASE_INSENSITIVE_ORDER)))
                .toList();
    }

    @GetMapping("/grades")
    @PreAuthorize("hasRole('FACULTY')")
    public List<FacultyStudentGradeOption> getMyStudentGrades(
            @RequestParam(required = false) Long academicYearId
    ) {
        AcademicYear academicYear = resolveAcademicYear(academicYearId);
        return resolveAuthorizedGrades(academicYear).stream()
                .map(grade -> new FacultyStudentGradeOption(grade.getId(), grade.getName()))
                .toList();
    }

    /**
     * Grade-level access follows the same authorization source as My Class Strength:
     * an approved, active timetable assignment to at least one active Section in a
     * Grade grants access to all active student enrollments in that Grade.
     */
    private List<Grade> resolveAuthorizedGrades(AcademicYear academicYear) {
        var faculty = userService.getPrincipal();
        Map<Long, Grade> gradesById = timetableRepository
                .findByFacultyAndStatusAndActiveTrue(faculty, TimetableStatus.APPROVED)
                .stream()
                .filter(timetable -> timetable.getAcademicYear() != null
                        && timetable.getAcademicYear().getId() != null
                        && timetable.getAcademicYear().getId().equals(academicYear.getId()))
                .filter(timetable -> timetable.getGrade() != null
                        && timetable.getGrade().isActive()
                        && timetable.getGrade().getAcademicYear() != null
                        && timetable.getGrade().getAcademicYear().getId() != null
                        && timetable.getGrade().getAcademicYear().getId().equals(academicYear.getId()))
                .filter(timetable -> timetable.getSection() != null && timetable.getSection().isActive())
                .map(Timetable::getGrade)
                .collect(Collectors.toMap(Grade::getId, Function.identity(),
                        (first, ignored) -> first, LinkedHashMap::new));

        return gradesById.values().stream()
                .sorted(Comparator.comparing(Grade::getName, String.CASE_INSENSITIVE_ORDER))
                .toList();
    }

    private AcademicYear resolveAcademicYear(Long academicYearId) {
        return academicYearId == null
                ? academicYearRepository.findByActiveTrue()
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Active academic year not found"))
                : academicYearRepository.findById(academicYearId)
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Academic year not found"));
    }

    public record FacultyStudentGradeOption(Long gradeId, String gradeName) {}

    private FacultyStudentResponse toResponse(StudentEnrollment enrollment) {
        var student = enrollment.getStudent();
        var grade = enrollment.getGrade();
        var section = enrollment.getSection();
        var year = enrollment.getAcademicYear();
        return FacultyStudentResponse.builder()
                .studentId(student.getId())
                .fullName(student.getFullName())
                .email(student.getEmail())
                .countryCode(student.getCountryCode())
                .phoneNumber(student.getPhoneNumber())
                .profileImageUrl(student.getProfileImagePath() == null ? null : "/user/" + student.getId() + "/profile/photo")
                .academicYearId(year.getId())
                .academicYearName(year.getName())
                .gradeId(grade.getId())
                .gradeName(grade.getName())
                .sectionId(section.getId())
                .sectionName(section.getName())
                .enrollmentActive(enrollment.isActive())
                .build();
    }
}
