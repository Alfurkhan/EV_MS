package com.zukunftai.evidyalaya.service;

import com.zukunftai.evidyalaya.database.*;
import com.zukunftai.evidyalaya.exception.APIException;
import com.zukunftai.evidyalaya.model.FacultyGradeAssignmentBatchRequest;
import com.zukunftai.evidyalaya.model.FacultyGradeAssignmentGroupUpdateRequest;
import com.zukunftai.evidyalaya.model.FacultyGradeAssignmentRequest;
import com.zukunftai.evidyalaya.model.FacultyGradeAssignmentResponse;
import com.zukunftai.evidyalaya.repository.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;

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
        return createBatch(new FacultyGradeAssignmentBatchRequest(request.academicYearId(), request.facultyId(),
                request.subjectId(), List.of(new FacultyGradeAssignmentBatchRequest.GradeSections(request.gradeId(), request.sectionIds()))));
    }

    /** Validates the complete selection before writing any row, so multi-grade allocation is atomic. */
    public List<FacultyGradeAssignmentResponse> createBatch(FacultyGradeAssignmentBatchRequest request) {
        AssignmentContext context = loadContext(request.academicYearId(), request.facultyId(), request.subjectId());
        List<PendingAssignment> pending = validateSelections(context, request.gradeAssignments());
        for (PendingAssignment item : pending) {
            if (assignmentRepository.existsByFacultyAndAcademicYearAndGradeAndSubjectAndSection(
                    context.faculty(), context.year(), item.grade(), context.subject(), item.section())) {
                throw new APIException("An assignment already exists for " + item.grade().getName() + ", Section " + item.section().getName() + ".",
                        HttpStatus.CONFLICT, "FACULTY_GRADE_ASSIGNMENT_EXISTS");
            }
        }
        ensureFacultySubject(context.subject(), context.faculty());
        return pending.stream().map(item -> toResponse(assignmentRepository.save(FacultyGradeAssignment.builder()
                .faculty(context.faculty()).academicYear(context.year()).grade(item.grade())
                .subject(context.subject()).section(item.section()).createdAt(Instant.now()).build()))).toList();
    }

    /** Replaces one grouped Faculty + year + grade + subject allocation. */
    public List<FacultyGradeAssignmentResponse> updateGroup(FacultyGradeAssignmentGroupUpdateRequest request) {
        AcademicYear sourceYear = academicYearRepository.findById(request.sourceAcademicYearId()).orElseThrow(() ->
                new APIException("Original academic year not found.", HttpStatus.NOT_FOUND, "ACADEMIC_YEAR_NOT_FOUND"));
        User sourceFaculty = userRepository.findById(request.sourceFacultyId()).orElseThrow(() ->
                new APIException("Original Faculty not found.", HttpStatus.NOT_FOUND, "FACULTY_NOT_FOUND"));
        Grade sourceGrade = gradeRepository.findById(request.sourceGradeId()).orElseThrow(() ->
                new APIException("Original Grade not found.", HttpStatus.NOT_FOUND, "GRADE_NOT_FOUND"));
        Subject sourceSubject = subjectRepository.findById(request.sourceSubjectId()).orElseThrow(() ->
                new APIException("Original subject not found.", HttpStatus.NOT_FOUND, "SUBJECT_NOT_FOUND"));
        List<FacultyGradeAssignment> previous = assignmentRepository.findByFacultyAndAcademicYearAndGradeAndSubject(
                sourceFaculty, sourceYear, sourceGrade, sourceSubject);
        if (previous.isEmpty()) throw new APIException("Assignment group not found.", HttpStatus.NOT_FOUND, "FACULTY_GRADE_ASSIGNMENT_NOT_FOUND");

        AssignmentContext target = loadContext(request.academicYearId(), request.facultyId(), request.subjectId());
        List<PendingAssignment> pending = validateSelections(target, List.of(
                new FacultyGradeAssignmentBatchRequest.GradeSections(request.gradeId(), request.sectionIds())));
        Set<String> sourceKeys = previous.stream().map(a -> key(a.getFaculty().getId(), a.getAcademicYear().getId(),
                a.getGrade().getId(), a.getSubject().getId(), a.getSection().getId())).collect(Collectors.toSet());
        for (PendingAssignment item : pending) {
            String targetKey = key(target.faculty().getId(), target.year().getId(), item.grade().getId(),
                    target.subject().getId(), item.section().getId());
            if (!sourceKeys.contains(targetKey) && assignmentRepository.existsByFacultyAndAcademicYearAndGradeAndSubjectAndSection(
                    target.faculty(), target.year(), item.grade(), target.subject(), item.section())) {
                throw new APIException("An assignment already exists for " + item.grade().getName() + ", Section " + item.section().getName() + ".",
                        HttpStatus.CONFLICT, "FACULTY_GRADE_ASSIGNMENT_EXISTS");
            }
        }
        ensureFacultySubject(target.subject(), target.faculty());
        boolean sameGroup = sourceFaculty.getId().equals(target.faculty().getId())
                && sourceYear.getId().equals(target.year().getId())
                && sourceGrade.getId().equals(request.gradeId())
                && sourceSubject.getId().equals(target.subject().getId());
        List<FacultyGradeAssignment> resultRows = new ArrayList<>();
        if (sameGroup) {
            Set<Long> desiredSectionIds = pending.stream().map(item -> item.section().getId()).collect(Collectors.toSet());
            List<FacultyGradeAssignment> removed = previous.stream()
                    .filter(row -> !desiredSectionIds.contains(row.getSection().getId())).toList();
            assignmentRepository.deleteAll(removed);
            Set<Long> existingSectionIds = previous.stream().map(row -> row.getSection().getId()).collect(Collectors.toSet());
            resultRows.addAll(previous.stream().filter(row -> desiredSectionIds.contains(row.getSection().getId())).toList());
            for (PendingAssignment item : pending) {
                if (!existingSectionIds.contains(item.section().getId())) {
                    resultRows.add(assignmentRepository.save(FacultyGradeAssignment.builder()
                            .faculty(target.faculty()).academicYear(target.year()).grade(item.grade()).subject(target.subject())
                            .section(item.section()).createdAt(Instant.now()).build()));
                }
            }
        } else {
            assignmentRepository.deleteAll(previous);
            for (PendingAssignment item : pending) {
                resultRows.add(assignmentRepository.save(FacultyGradeAssignment.builder()
                        .faculty(target.faculty()).academicYear(target.year()).grade(item.grade()).subject(target.subject())
                        .section(item.section()).createdAt(Instant.now()).build()));
            }
        }
        return resultRows.stream().map(this::toResponse).toList();
    }

    private AssignmentContext loadContext(Long yearId, Long facultyId, Long subjectId) {
        AcademicYear year = academicYearRepository.findById(yearId).orElseThrow(() ->
                new APIException("Academic year not found.", HttpStatus.NOT_FOUND, "ACADEMIC_YEAR_NOT_FOUND"));
        User faculty = userRepository.findById(facultyId).orElseThrow(() ->
                new APIException("Faculty not found.", HttpStatus.NOT_FOUND, "FACULTY_NOT_FOUND"));
        if (faculty.getRoles() == null || faculty.getRoles().stream().noneMatch(r -> r.getName() == RoleName.ROLE_FACULTY)
                || !faculty.isAccountEnabled() || faculty.isAccountLocked() || faculty.isAccountDeleted()) {
            throw new APIException("Select an active Faculty account.", HttpStatus.BAD_REQUEST, "INVALID_FACULTY");
        }
        Subject subject = subjectRepository.findById(subjectId).orElseThrow(() ->
                new APIException("Subject not found.", HttpStatus.NOT_FOUND, "SUBJECT_NOT_FOUND"));
        if (!subject.isActive()) throw new APIException("Select an active subject.", HttpStatus.BAD_REQUEST, "SUBJECT_INACTIVE");
        return new AssignmentContext(year, faculty, subject);
    }

    private List<PendingAssignment> validateSelections(AssignmentContext context,
            List<FacultyGradeAssignmentBatchRequest.GradeSections> selections) {
        List<PendingAssignment> pending = new ArrayList<>();
        Set<String> unique = new HashSet<>();
        for (var selection : selections) {
            Grade grade = gradeRepository.findById(selection.gradeId()).orElseThrow(() ->
                    new APIException("Grade not found.", HttpStatus.NOT_FOUND, "GRADE_NOT_FOUND"));
            if (!grade.isActive() || !grade.getAcademicYear().getId().equals(context.year().getId())) {
                throw new APIException("The selected Grade does not belong to this academic year or is inactive.",
                        HttpStatus.BAD_REQUEST, "GRADE_YEAR_MISMATCH");
            }
            if (grade.getSubjects() == null || !grade.getSubjects().contains(context.subject())) {
                throw new APIException("The selected subject is not assigned to Grade " + grade.getName() + ".",
                        HttpStatus.BAD_REQUEST, "GRADE_SUBJECT_ASSIGNMENT_REQUIRED");
            }
            for (Long sectionId : selection.sectionIds().stream().distinct().toList()) {
                Section section = sectionRepository.findById(sectionId).orElseThrow(() ->
                        new APIException("Section not found: " + sectionId, HttpStatus.NOT_FOUND, "SECTION_NOT_FOUND"));
                if (!section.isActive() || !section.getGrade().getId().equals(grade.getId())) {
                    throw new APIException("Every selected section must be active and belong to its selected Grade.",
                            HttpStatus.BAD_REQUEST, "SECTION_GRADE_MISMATCH");
                }
                String uniqueKey = key(context.faculty().getId(), context.year().getId(), grade.getId(),
                        context.subject().getId(), section.getId());
                if (!unique.add(uniqueKey)) throw new APIException("A section was selected more than once.",
                        HttpStatus.BAD_REQUEST, "DUPLICATE_SECTION_SELECTION");
                pending.add(new PendingAssignment(grade, section));
            }
        }
        if (pending.isEmpty()) throw new APIException("Select at least one section.", HttpStatus.BAD_REQUEST, "SECTIONS_REQUIRED");
        return pending;
    }

    private void ensureFacultySubject(Subject subject, User faculty) {
        if (subject.getFaculties() == null) subject.setFaculties(new HashSet<>());
        if (subject.getFaculties().add(faculty)) subjectRepository.save(subject);
    }

    private String key(Long facultyId, Long yearId, Long gradeId, Long subjectId, Long sectionId) {
        return String.join(":", facultyId.toString(), yearId.toString(), gradeId.toString(), subjectId.toString(), sectionId.toString());
    }

    private record AssignmentContext(AcademicYear year, User faculty, Subject subject) {}
    private record PendingAssignment(Grade grade, Section section) {}

    public void delete(Long id) {
        FacultyGradeAssignment assignment = assignmentRepository.findById(id).orElseThrow(() ->
                new APIException("Grade assignment not found.", HttpStatus.NOT_FOUND, "FACULTY_GRADE_ASSIGNMENT_NOT_FOUND"));
        assignmentRepository.delete(assignment);
    }

    public void deleteGroup(Long academicYearId, Long facultyId, Long gradeId, Long subjectId) {
        AcademicYear year = academicYearRepository.findById(academicYearId).orElseThrow(() ->
                new APIException("Academic year not found.", HttpStatus.NOT_FOUND, "ACADEMIC_YEAR_NOT_FOUND"));
        User faculty = userRepository.findById(facultyId).orElseThrow(() ->
                new APIException("Faculty not found.", HttpStatus.NOT_FOUND, "FACULTY_NOT_FOUND"));
        Grade grade = gradeRepository.findById(gradeId).orElseThrow(() ->
                new APIException("Grade not found.", HttpStatus.NOT_FOUND, "GRADE_NOT_FOUND"));
        Subject subject = subjectRepository.findById(subjectId).orElseThrow(() ->
                new APIException("Subject not found.", HttpStatus.NOT_FOUND, "SUBJECT_NOT_FOUND"));
        List<FacultyGradeAssignment> rows = assignmentRepository.findByFacultyAndAcademicYearAndGradeAndSubject(faculty, year, grade, subject);
        if (rows.isEmpty()) throw new APIException("Assignment group not found.", HttpStatus.NOT_FOUND, "FACULTY_GRADE_ASSIGNMENT_NOT_FOUND");
        assignmentRepository.deleteAll(rows);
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
