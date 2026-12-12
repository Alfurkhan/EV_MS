package com.zukunftai.evidyalaya.service;

import com.zukunftai.evidyalaya.database.*;
import com.zukunftai.evidyalaya.exception.APIException;
import com.zukunftai.evidyalaya.model.FacultyGradeAssignmentRequest;
import com.zukunftai.evidyalaya.model.FacultyGradeAssignmentResponse;
import com.zukunftai.evidyalaya.repository.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;

@Service
@Transactional
public class FacultyGradeAssignmentService {
    private final FacultyGradeAssignmentRepository assignmentRepository;
    private final UserRepository userRepository;
    private final AcademicYearRepository academicYearRepository;
    private final GradeRepository gradeRepository;
    private final SubjectRepository subjectRepository;
    private final SectionRepository sectionRepository;

    public FacultyGradeAssignmentService(FacultyGradeAssignmentRepository assignmentRepository,
            UserRepository userRepository, AcademicYearRepository academicYearRepository,
            GradeRepository gradeRepository, SubjectRepository subjectRepository,
            SectionRepository sectionRepository) {
        this.assignmentRepository = assignmentRepository;
        this.userRepository = userRepository;
        this.academicYearRepository = academicYearRepository;
        this.gradeRepository = gradeRepository;
        this.subjectRepository = subjectRepository;
        this.sectionRepository = sectionRepository;
    }

    @Transactional(readOnly = true)
    public List<FacultyGradeAssignmentResponse> getAll() {
        return assignmentRepository.findAllByOrderByAcademicYearNameAscGradeNameAscSubjectNameAscSectionNameAsc()
                .stream().map(this::toResponse).toList();
    }

    @Transactional(readOnly = true)
    public List<FacultyGradeAssignmentResponse> getForCurrentFaculty() {
        User faculty = currentFaculty();
        AcademicYear activeYear = academicYearRepository.findByActiveTrue().orElseThrow(() ->
                new APIException("No active academic year is configured.", HttpStatus.NOT_FOUND, "ACTIVE_ACADEMIC_YEAR_NOT_FOUND"));
        return assignmentRepository.findByFacultyAndAcademicYearOrderBySubjectNameAscGradeNameAscSectionNameAsc(faculty, activeYear)
                .stream().map(this::toResponse).toList();
    }

    public List<FacultyGradeAssignmentResponse> create(FacultyGradeAssignmentRequest request) {
        AcademicYear year = academicYearRepository.findById(request.academicYearId()).orElseThrow(() ->
                new APIException("Academic year not found.", HttpStatus.NOT_FOUND, "ACADEMIC_YEAR_NOT_FOUND"));
        User faculty = userRepository.findById(request.facultyId()).orElseThrow(() ->
                new APIException("Faculty not found.", HttpStatus.NOT_FOUND, "FACULTY_NOT_FOUND"));
        if (faculty.getRoles() == null || faculty.getRoles().stream().noneMatch(r -> r.getName() == RoleName.ROLE_FACULTY)
                || !faculty.isAccountEnabled() || faculty.isAccountLocked() || faculty.isAccountDeleted()) {
            throw new APIException("Select an active Faculty account.", HttpStatus.BAD_REQUEST, "INVALID_FACULTY");
        }
        Grade grade = gradeRepository.findById(request.gradeId()).orElseThrow(() ->
                new APIException("Grade not found.", HttpStatus.NOT_FOUND, "GRADE_NOT_FOUND"));
        if (!grade.isActive() || !grade.getAcademicYear().getId().equals(year.getId())) {
            throw new APIException("The selected Grade does not belong to this academic year or is inactive.",
                    HttpStatus.BAD_REQUEST, "GRADE_YEAR_MISMATCH");
        }
        Subject subject = subjectRepository.findById(request.subjectId()).orElseThrow(() ->
                new APIException("Subject not found.", HttpStatus.NOT_FOUND, "SUBJECT_NOT_FOUND"));
        if (!subject.isActive()) {
            throw new APIException("Select an active subject.",
                    HttpStatus.BAD_REQUEST, "SUBJECT_INACTIVE");
        }
        if (subject.getFaculties() == null) {
            subject.setFaculties(new java.util.HashSet<>());
        }
        // Grade Assignments is the single workflow for teaching allocation.
        // Reuse an existing Faculty–Subject association or create it here.
        if (subject.getFaculties().add(faculty)) {
            subjectRepository.save(subject);
        }
        if (grade.getSubjects() == null || !grade.getSubjects().contains(subject)) {
            throw new APIException("The selected subject is not assigned to this Grade.",
                    HttpStatus.BAD_REQUEST, "GRADE_SUBJECT_ASSIGNMENT_REQUIRED");
        }

        List<FacultyGradeAssignmentResponse> created = request.sectionIds().stream().distinct().map(sectionId -> {
            Section section = sectionRepository.findById(sectionId).orElseThrow(() ->
                    new APIException("Section not found: " + sectionId, HttpStatus.NOT_FOUND, "SECTION_NOT_FOUND"));
            if (!section.isActive() || !section.getGrade().getId().equals(grade.getId())) {
                throw new APIException("Every selected section must be active and belong to the selected Grade.",
                        HttpStatus.BAD_REQUEST, "SECTION_GRADE_MISMATCH");
            }
            if (assignmentRepository.existsByFacultyAndAcademicYearAndGradeAndSubjectAndSection(faculty, year, grade, subject, section)) {
                throw new APIException("An assignment already exists for " + section.getName() + ".",
                        HttpStatus.CONFLICT, "FACULTY_GRADE_ASSIGNMENT_EXISTS");
            }
            FacultyGradeAssignment saved = assignmentRepository.save(FacultyGradeAssignment.builder()
                    .faculty(faculty).academicYear(year).grade(grade).subject(subject).section(section)
                    .createdAt(Instant.now()).build());
            return toResponse(saved);
        }).toList();
        return created;
    }

    public void delete(Long id) {
        FacultyGradeAssignment assignment = assignmentRepository.findById(id).orElseThrow(() ->
                new APIException("Grade assignment not found.", HttpStatus.NOT_FOUND, "FACULTY_GRADE_ASSIGNMENT_NOT_FOUND"));
        assignmentRepository.delete(assignment);
    }

    private User currentFaculty() {
        String username = org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication().getName();
        User faculty = userRepository.findByUsername(username).orElseThrow(() ->
                new APIException("Authenticated user not found.", HttpStatus.NOT_FOUND, "AUTHENTICATED_USER_NOT_FOUND"));
        if (faculty.getRoles() == null || faculty.getRoles().stream().noneMatch(r -> r.getName() == RoleName.ROLE_FACULTY)) {
            throw new APIException("Only Faculty members can access these assignments.", HttpStatus.FORBIDDEN, "USER_IS_NOT_FACULTY");
        }
        return faculty;
    }

    private FacultyGradeAssignmentResponse toResponse(FacultyGradeAssignment a) {
        return FacultyGradeAssignmentResponse.builder().id(a.getId())
                .academicYearId(a.getAcademicYear().getId()).academicYearName(a.getAcademicYear().getName())
                .facultyId(a.getFaculty().getId()).facultyName(a.getFaculty().getFullName()).facultyEmail(a.getFaculty().getEmail())
                .gradeId(a.getGrade().getId()).gradeName(a.getGrade().getName())
                .subjectId(a.getSubject().getId()).subjectName(a.getSubject().getName()).subjectCode(a.getSubject().getCode())
                .sectionId(a.getSection().getId()).sectionName(a.getSection().getName()).build();
    }
}
