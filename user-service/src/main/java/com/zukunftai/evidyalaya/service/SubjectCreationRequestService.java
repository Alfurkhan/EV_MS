package com.zukunftai.evidyalaya.service;

import com.zukunftai.evidyalaya.database.*;
import com.zukunftai.evidyalaya.exception.APIException;
import com.zukunftai.evidyalaya.model.SubjectCreationRequestCreate;
import com.zukunftai.evidyalaya.model.SubjectCreationRequestResponse;
import com.zukunftai.evidyalaya.model.SubjectCreationRequestReview;
import com.zukunftai.evidyalaya.repository.*;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.*;

@Service
@Transactional
public class SubjectCreationRequestService {
    private final SubjectCreationRequestRepository requestRepository;
    private final UserRepository userRepository;
    private final AcademicYearRepository academicYearRepository;
    private final GradeRepository gradeRepository;
    private final SectionRepository sectionRepository;
    private final SubjectRepository subjectRepository;
    private final FacultyGradeAssignmentRepository assignmentRepository;
    private final NotificationService notificationService;
    private final StudentEnrollmentRepository studentEnrollmentRepository;
    private final ActivityFeedService activityFeedService;

    public SubjectCreationRequestService(SubjectCreationRequestRepository requestRepository,
            UserRepository userRepository, AcademicYearRepository academicYearRepository,
            GradeRepository gradeRepository, SectionRepository sectionRepository,
            SubjectRepository subjectRepository, FacultyGradeAssignmentRepository assignmentRepository,
            NotificationService notificationService, StudentEnrollmentRepository studentEnrollmentRepository,
            ActivityFeedService activityFeedService) {
        this.requestRepository = requestRepository;
        this.userRepository = userRepository;
        this.academicYearRepository = academicYearRepository;
        this.gradeRepository = gradeRepository;
        this.sectionRepository = sectionRepository;
        this.subjectRepository = subjectRepository;
        this.assignmentRepository = assignmentRepository;
        this.notificationService = notificationService;
        this.studentEnrollmentRepository = studentEnrollmentRepository;
        this.activityFeedService = activityFeedService;
    }

    public SubjectCreationRequestResponse submit(SubjectCreationRequestCreate payload) {
        User faculty = currentUser(RoleName.ROLE_FACULTY);
        AcademicYear year = academicYearRepository.findByActiveTrue().orElseThrow(() ->
                new APIException("No active academic year is configured.", HttpStatus.NOT_FOUND, "ACTIVE_ACADEMIC_YEAR_NOT_FOUND"));
        String name = normalize(payload.name());
        String code = normalize(payload.code());
        List<Selection> selections = validateSelections(year, payload.gradeAssignments());

        SubjectCreationRequest request = SubjectCreationRequest.builder()
                .faculty(faculty).academicYear(year).subjectName(name).subjectCode(code)
                .description(trimToNull(payload.description())).status(SubjectCreationRequestStatus.PENDING)
                .createdAt(Instant.now()).updatedAt(Instant.now()).build();
        selections.forEach(selection -> request.getAssignments().add(SubjectCreationRequestAssignment.builder()
                .request(request).grade(selection.grade()).section(selection.section()).build()));
        SubjectCreationRequest saved = requestRepository.save(request);
        notificationService.createForUsersAndAdmins(List.of(), new com.zukunftai.evidyalaya.model.NotificationCommand(
                "SUBJECT_REQUEST", saved.getId(), "New subject request",
                faculty.getFullName() + " submitted a request for " + saved.getSubjectName() + " (" + saved.getSubjectCode() + ").",
                "ACADEMIC", "NORMAL", "/academic-management", "SUBJECT_REQUEST:" + saved.getId() + ":SUBMITTED"));
        activityFeedService.record("SUBJECT_REQUEST_SUBMITTED", "Faculty submitted a subject request",
                faculty.getFullName() + " requested " + saved.getSubjectName() + " (" + saved.getSubjectCode() + ").",
                "/academic-management?tab=subjects", List.of(faculty));
        return toResponse(saved);
    }

    @Transactional(readOnly = true)
    public List<SubjectCreationRequestResponse> getMine() {
        User faculty = currentUser(RoleName.ROLE_FACULTY);
        return requestRepository.findByFacultyOrderByCreatedAtDesc(faculty).stream().map(this::toResponse).toList();
    }

    @Transactional(readOnly = true)
    public List<SubjectCreationRequestResponse> getAll() {
        currentUser(RoleName.ROLE_ADMIN);
        return requestRepository.findAllByOrderByCreatedAtDesc().stream().map(this::toResponse).toList();
    }

    public SubjectCreationRequestResponse approve(Long id, SubjectCreationRequestReview payload) {
        User admin = currentUser(RoleName.ROLE_ADMIN);
        SubjectCreationRequest request = requestRepository.findById(id).orElseThrow(() ->
                new APIException("Subject request not found.", HttpStatus.NOT_FOUND, "SUBJECT_REQUEST_NOT_FOUND"));
        ensurePending(request);

        List<SubjectCreationRequestCreate.GradeSections> desired = payload.gradeAssignments() == null
                || payload.gradeAssignments().isEmpty()
                ? request.getAssignments().stream().collect(java.util.stream.Collectors.groupingBy(
                        item -> item.getGrade().getId(),
                        LinkedHashMap::new,
                        java.util.stream.Collectors.mapping(item -> item.getSection().getId(), java.util.stream.Collectors.toList())))
                    .entrySet().stream().map(entry -> new SubjectCreationRequestCreate.GradeSections(entry.getKey(), entry.getValue())).toList()
                : payload.gradeAssignments();
        List<Selection> selections = validateSelections(request.getAcademicYear(), desired);

        Subject subject;
        if (payload.subjectId() != null) {
            subject = subjectRepository.findById(payload.subjectId()).orElseThrow(() ->
                    new APIException("Selected existing subject was not found.", HttpStatus.NOT_FOUND, "SUBJECT_NOT_FOUND"));
            if (!subject.isActive()) subject.setActive(true);
        } else {
            Optional<Subject> sameName = subjectRepository.findByName(normalize(request.getSubjectName()));
            Optional<Subject> sameCode = subjectRepository.findByCode(normalize(request.getSubjectCode()));
            if (sameName.isPresent() || sameCode.isPresent()) {
                throw new APIException("A subject with this name or code already exists. Select that existing subject in the approval form, or reject this request.",
                        HttpStatus.CONFLICT, "EXISTING_SUBJECT_REUSE_REQUIRED");
            }
            Instant now = Instant.now();
            subject = subjectRepository.save(Subject.builder().name(normalize(request.getSubjectName()))
                    .code(normalize(request.getSubjectCode())).description(request.getDescription())
                    .active(true).createdAt(now).updatedAt(now).build());
        }

        subject.getFaculties().add(request.getFaculty());
        for (Selection selection : selections) {
            selection.grade().getSubjects().add(subject);
            boolean exists = assignmentRepository.existsByFacultyAndAcademicYearAndGradeAndSubjectAndSection(
                    request.getFaculty(), request.getAcademicYear(), selection.grade(), subject, selection.section());
            if (!exists) assignmentRepository.save(FacultyGradeAssignment.builder()
                    .faculty(request.getFaculty()).academicYear(request.getAcademicYear())
                    .grade(selection.grade()).subject(subject).section(selection.section())
                    .createdAt(Instant.now()).build());
        }
        subject.setUpdatedAt(Instant.now());
        subjectRepository.save(subject);

        synchronizeRequestAssignments(request, selections);
        request.setSubject(subject);
        request.setReviewedBy(admin);
        request.setStatus(SubjectCreationRequestStatus.APPROVED);
        request.setReviewedAt(Instant.now());
        request.setUpdatedAt(Instant.now());
        request.setRejectionReason(null);
        SubjectCreationRequest saved = requestRepository.save(request);
        notificationService.createForUsers(List.of(saved.getFaculty()), new com.zukunftai.evidyalaya.model.NotificationCommand(
                "SUBJECT_REQUEST", saved.getId(), "Subject request approved",
                "Your request for " + saved.getSubjectName() + " has been approved and assigned.",
                "ACADEMIC", "NORMAL", "/courses", "SUBJECT_REQUEST:" + saved.getId() + ":APPROVED"));

        // Notify only active students in the Grade/Section combinations approved by Admin.
        Map<Long, User> affectedStudents = new LinkedHashMap<>();
        for (Selection selection : selections) {
            studentEnrollmentRepository
                    .findByAcademicYearAndGradeAndSectionAndActiveTrue(
                            request.getAcademicYear(), selection.grade(), selection.section())
                    .stream()
                    .map(StudentEnrollment::getStudent)
                    .filter(Objects::nonNull)
                    .filter(student -> student.getId() != null)
                    .forEach(student -> affectedStudents.putIfAbsent(student.getId(), student));
        }
        List<User> activityAudience = new ArrayList<>();
        activityAudience.add(saved.getFaculty());
        activityAudience.addAll(affectedStudents.values());
        activityFeedService.record("SUBJECT_ADDED", "New subject added",
                subject.getName() + " was added for the approved Grade/Section assignments.",
                "/my-subjects", activityAudience);
        if (!affectedStudents.isEmpty()) {
            notificationService.createForUsers(affectedStudents.values(),
                    new com.zukunftai.evidyalaya.model.NotificationCommand(
                            "SUBJECT", subject.getId(), "New subject added",
                            subject.getName() + " (" + subject.getCode()
                                    + ") has been added to your Grade/Section.",
                            "SUBJECTS", "NORMAL", "/my-subjects",
                            "SUBJECT_REQUEST:" + saved.getId() + ":STUDENTS_ADDED"));
        }
        return toResponse(saved);
    }

    public SubjectCreationRequestResponse reject(Long id, String reason) {
        User admin = currentUser(RoleName.ROLE_ADMIN);
        if (reason == null || reason.isBlank()) {
            throw new APIException("A rejection reason is required.", HttpStatus.BAD_REQUEST, "REJECTION_REASON_REQUIRED");
        }
        SubjectCreationRequest request = requestRepository.findById(id).orElseThrow(() ->
                new APIException("Subject request not found.", HttpStatus.NOT_FOUND, "SUBJECT_REQUEST_NOT_FOUND"));
        ensurePending(request);
        request.setStatus(SubjectCreationRequestStatus.REJECTED);
        request.setReviewedBy(admin);
        request.setRejectionReason(reason.trim());
        request.setReviewedAt(Instant.now());
        request.setUpdatedAt(Instant.now());
        SubjectCreationRequest saved = requestRepository.save(request);
        notificationService.createForUsers(List.of(saved.getFaculty()), new com.zukunftai.evidyalaya.model.NotificationCommand(
                "SUBJECT_REQUEST", saved.getId(), "Subject request rejected",
                "Your request for " + saved.getSubjectName() + " was rejected. Reason: " + saved.getRejectionReason(),
                "ACADEMIC", "NORMAL", "/courses", "SUBJECT_REQUEST:" + saved.getId() + ":REJECTED"));
        activityFeedService.record("SUBJECT_REQUEST_REJECTED", "Subject request rejected",
                "The request for " + saved.getSubjectName() + " was rejected.", "/courses", List.of(saved.getFaculty()));
        return toResponse(saved);
    }

    /**
     * Synchronize the request's assignment rows without deleting and reinserting
     * unchanged Grade/Section pairs. The assignment table has a unique
     * (request_id, grade_id, section_id) constraint, and recreating identical
     * rows in one flush can race Hibernate's orphan-removal ordering.
     */
    private void synchronizeRequestAssignments(SubjectCreationRequest request, List<Selection> selections) {
        Set<String> desiredKeys = new HashSet<>();
        for (Selection selection : selections) {
            desiredKeys.add(selection.grade().getId() + ":" + selection.section().getId());
        }

        request.getAssignments().removeIf(existing ->
                !desiredKeys.contains(existing.getGrade().getId() + ":" + existing.getSection().getId()));

        Set<String> existingKeys = new HashSet<>();
        request.getAssignments().forEach(existing ->
                existingKeys.add(existing.getGrade().getId() + ":" + existing.getSection().getId()));

        for (Selection selection : selections) {
            String key = selection.grade().getId() + ":" + selection.section().getId();
            if (existingKeys.add(key)) {
                request.getAssignments().add(SubjectCreationRequestAssignment.builder()
                        .request(request).grade(selection.grade()).section(selection.section()).build());
            }
        }
    }

    private List<Selection> validateSelections(AcademicYear year, List<SubjectCreationRequestCreate.GradeSections> requested) {
        List<Selection> result = new ArrayList<>();
        Set<String> unique = new HashSet<>();
        for (var item : requested) {
            Grade grade = gradeRepository.findById(item.gradeId()).orElseThrow(() ->
                    new APIException("Selected Grade was not found.", HttpStatus.NOT_FOUND, "GRADE_NOT_FOUND"));
            if (!grade.isActive() || !grade.getAcademicYear().getId().equals(year.getId())) {
                throw new APIException("Every Grade must be active and belong to the current academic year.",
                        HttpStatus.BAD_REQUEST, "GRADE_YEAR_MISMATCH");
            }
            for (Long sectionId : item.sectionIds()) {
                Section section = sectionRepository.findById(sectionId).orElseThrow(() ->
                        new APIException("Selected Section was not found.", HttpStatus.NOT_FOUND, "SECTION_NOT_FOUND"));
                if (!section.isActive() || !section.getGrade().getId().equals(grade.getId())) {
                    throw new APIException("Every Section must be active and belong to its selected Grade.",
                            HttpStatus.BAD_REQUEST, "SECTION_GRADE_MISMATCH");
                }
                if (!unique.add(grade.getId() + ":" + section.getId())) {
                    throw new APIException("A Grade and Section combination was selected more than once.",
                            HttpStatus.BAD_REQUEST, "DUPLICATE_SECTION_SELECTION");
                }
                result.add(new Selection(grade, section));
            }
        }
        if (result.isEmpty()) throw new APIException("Select at least one Grade and Section.", HttpStatus.BAD_REQUEST, "SECTIONS_REQUIRED");
        return result;
    }

    private User currentUser(RoleName requiredRole) {
        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        User user = userRepository.findByUsername(username).orElseThrow(() ->
                new APIException("Authenticated user not found.", HttpStatus.NOT_FOUND, "AUTHENTICATED_USER_NOT_FOUND"));
        boolean hasRole = user.getRoles() != null && user.getRoles().stream().anyMatch(role -> role.getName() == requiredRole);
        if (!hasRole) throw new APIException("You are not authorized to perform this action.", HttpStatus.FORBIDDEN, "INSUFFICIENT_ROLE");
        return user;
    }

    private void ensurePending(SubjectCreationRequest request) {
        if (request.getStatus() != SubjectCreationRequestStatus.PENDING) {
            throw new APIException("This subject request has already been reviewed.", HttpStatus.CONFLICT, "SUBJECT_REQUEST_ALREADY_REVIEWED");
        }
    }

    private SubjectCreationRequestResponse toResponse(SubjectCreationRequest request) {
        return new SubjectCreationRequestResponse(request.getId(), request.getFaculty().getId(),
                request.getFaculty().getFullName(), request.getFaculty().getEmail(),
                request.getAcademicYear().getId(), request.getAcademicYear().getName(),
                request.getSubjectName(), request.getSubjectCode(), request.getDescription(),
                request.getStatus().name(), request.getSubject() == null ? null : request.getSubject().getId(),
                request.getSubject() == null ? null : request.getSubject().getName(),
                request.getRejectionReason(), request.getCreatedAt(), request.getReviewedAt(),
                request.getAssignments().stream().map(item -> new SubjectCreationRequestResponse.Assignment(
                        item.getGrade().getId(), item.getGrade().getName(),
                        item.getSection().getId(), item.getSection().getName())).toList());
    }

    private String normalize(String value) { return value.trim().replaceAll("\\s+", " "); }
    private String trimToNull(String value) { return value == null || value.isBlank() ? null : value.trim(); }
    private record Selection(Grade grade, Section section) {}
}
