package com.zukunftai.evidyalaya.service.impl;

import com.zukunftai.evidyalaya.database.*;
import com.zukunftai.evidyalaya.repository.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

import java.net.URI;
import java.nio.file.Path;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Objects;

@Service
public class LearningResourceService {
    private final LearningResourceRepository resourceRepository;
    private final SyllabusRepository syllabusRepository;
    private final SyllabusTopicRepository topicRepository;
    private final UserRepository userRepository;
    private final FacultyGradeAssignmentRepository assignmentRepository;
    private final LearningResourceStorageService storageService;
    private final AcademicYearRepository academicYearRepository;
    private final StudentEnrollmentRepository studentEnrollmentRepository;

    public LearningResourceService(LearningResourceRepository resourceRepository,
            SyllabusRepository syllabusRepository, SyllabusTopicRepository topicRepository,
            UserRepository userRepository, FacultyGradeAssignmentRepository assignmentRepository,
            LearningResourceStorageService storageService,
            AcademicYearRepository academicYearRepository,
            StudentEnrollmentRepository studentEnrollmentRepository) {
        this.resourceRepository = resourceRepository;
        this.syllabusRepository = syllabusRepository;
        this.topicRepository = topicRepository;
        this.userRepository = userRepository;
        this.assignmentRepository = assignmentRepository;
        this.storageService = storageService;
        this.academicYearRepository = academicYearRepository;
        this.studentEnrollmentRepository = studentEnrollmentRepository;
    }

    @Transactional(readOnly = true)
    public List<ResourceResponse> listForUnit(Long syllabusId, Long unitId) {
        User faculty = currentFaculty();
        Syllabus syllabus = ownedSyllabus(syllabusId, faculty);
        validateAssignment(faculty, syllabus);
        SyllabusTopic unit = ownedUnit(unitId, syllabusId, faculty);
        String key = unitKey(unit);
        return resourceRepository.findBySyllabusAcademicYearIdAndSyllabusGradeIdAndSyllabusSectionIdAndSyllabusSubjectIdAndUnitKeyOrderByCreatedAtDesc(
                        syllabus.getAcademicYear().getId(), syllabus.getGrade().getId(), syllabus.getSection().getId(),
                        syllabus.getSubject().getId(), key)
                .stream().map(this::toResponse).toList();
    }

    @Transactional
    public ResourceResponse upload(Long syllabusId, Long unitId, String title, String description,
                                   MultipartFile file) {
        User faculty = currentFaculty();
        Syllabus syllabus = ownedSyllabus(syllabusId, faculty);
        validateAssignment(faculty, syllabus);
        SyllabusTopic unit = ownedUnit(unitId, syllabusId, faculty);
        validateText(title, description);
        LearningResourceStorageService.StoredFile stored = storageService.store(file);
        try {
            Instant now = Instant.now();
            LearningResource resource = LearningResource.builder()
                    .syllabus(syllabus).syllabusTopic(unit).unitKey(unitKey(unit))
                    .unitTitle(unit.getTitle()).faculty(faculty)
                    .title(title.trim()).description(cleanDescription(description))
                    .resourceType("FILE").status("DRAFT")
                    .filePath(stored.storedPath()).originalFileName(stored.originalName())
                    .contentType(stored.contentType()).fileSize(stored.fileSize())
                    .createdAt(now).updatedAt(now).build();
            return toResponse(resourceRepository.save(resource));
        } catch (RuntimeException ex) {
            storageService.deleteOnRollback(stored.storedPath());
            throw ex;
        }
    }

    @Transactional
    public ResourceResponse addLink(Long syllabusId, Long unitId, String title, String description, String url) {
        User faculty = currentFaculty();
        Syllabus syllabus = ownedSyllabus(syllabusId, faculty);
        validateAssignment(faculty, syllabus);
        SyllabusTopic unit = ownedUnit(unitId, syllabusId, faculty);
        validateText(title, description);
        String safeUrl = validateUrl(url);
        Instant now = Instant.now();
        LearningResource resource = LearningResource.builder()
                .syllabus(syllabus).syllabusTopic(unit).unitKey(unitKey(unit))
                .unitTitle(unit.getTitle()).faculty(faculty)
                .title(title.trim()).description(cleanDescription(description))
                .resourceType("LINK").status("DRAFT").externalUrl(safeUrl)
                .createdAt(now).updatedAt(now).build();
        return toResponse(resourceRepository.save(resource));
    }

    @Transactional
    public ResourceResponse update(Long resourceId, String title, String description) {
        User faculty = currentFaculty();
        LearningResource resource = ownedResource(resourceId, faculty);
        validateText(title, description);
        resource.setTitle(title.trim());
        resource.setDescription(cleanDescription(description));
        resource.setUpdatedAt(Instant.now());
        return toResponse(resourceRepository.save(resource));
    }

    @Transactional
    public ResourceResponse publish(Long resourceId, boolean publish) {
        User faculty = currentFaculty();
        LearningResource resource = ownedResource(resourceId, faculty);
        if (publish) {
            List<SyllabusTopic> topics = topicRepository.findBySyllabusIdOrderByPositionAsc(resource.getSyllabus().getId());
            SyllabusTopic unit = topics.stream()
                    .filter(topic -> "SECTION".equalsIgnoreCase(topic.getNodeType()))
                    .filter(topic -> unitKey(topic).equals(resource.getUnitKey()))
                    .findFirst()
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.CONFLICT,
                            "This resource's syllabus unit no longer exists. Review the syllabus before publishing."));
            // Syllabus replacement recreates topic rows. Re-resolve the stable logical unit key
            // instead of relying on the old syllabus_topic_id foreign key.
            resource.setSyllabusTopic(unit);
            List<SyllabusTopic> learningItems = topics.stream()
                    .filter(topic -> !"SECTION".equalsIgnoreCase(topic.getNodeType()))
                    .filter(topic -> isDescendantOf(topic, unit))
                    .toList();
            if (learningItems.isEmpty() || learningItems.stream().anyMatch(topic -> !topic.isCompleted())) {
                throw new ResponseStatusException(HttpStatus.CONFLICT,
                        "Complete every topic and subtopic in this unit before publishing its learning resources.");
            }
            resource.setStatus("PUBLISHED");
            resource.setPublishedAt(Instant.now());
            resource.setPublishedBy(faculty);
        } else {
            resource.setStatus("DRAFT");
            resource.setPublishedAt(null);
            resource.setPublishedBy(null);
        }
        resource.setUpdatedAt(Instant.now());
        return toResponse(resourceRepository.save(resource));
    }

    @Transactional
    public void delete(Long resourceId) {
        User faculty = currentFaculty();
        LearningResource resource = ownedResource(resourceId, faculty);
        String path = resource.getFilePath();
        resourceRepository.delete(resource);
        if (path != null) storageService.deleteAfterCommit(path);
    }

    @Transactional(readOnly = true)
    public List<StudentResourceResponse> listPublishedForStudent(Long subjectId) {
        StudentScope scope = currentStudentScope(subjectId);
        return resourceRepository
                .findBySyllabusAcademicYearIdAndSyllabusGradeIdAndSyllabusSectionIdAndSyllabusSubjectIdAndStatusOrderByPublishedAtDesc(
                        scope.academicYear().getId(), scope.grade().getId(), scope.section().getId(),
                        subjectId, "PUBLISHED")
                .stream().map(resource -> new StudentResourceResponse(resource.getId(),
                        resource.getUnitTitle(), resource.getTitle(), resource.getDescription(),
                        resource.getResourceType(), resource.getOriginalFileName(), resource.getContentType(),
                        resource.getExternalUrl(), resource.getFaculty().getFullName(), resource.getPublishedAt()))
                .toList();
    }

    @Transactional(readOnly = true)
    public FileDownload getFileForStudent(Long resourceId) {
        LearningResource resource = resourceRepository.findById(resourceId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Learning resource not found."));
        StudentScope scope = currentStudentScope(resource.getSyllabus().getSubject().getId());
        if (!resource.getSyllabus().getAcademicYear().getId().equals(scope.academicYear().getId())
                || !resource.getSyllabus().getGrade().getId().equals(scope.grade().getId())
                || !resource.getSyllabus().getSection().getId().equals(scope.section().getId())) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Published learning resource not found.");
        }
        if (!"PUBLISHED".equalsIgnoreCase(resource.getStatus())) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Published learning resource not found.");
        }
        if (!"FILE".equalsIgnoreCase(resource.getResourceType())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "This learning resource is an external link.");
        }
        Path path = storageService.resolve(resource.getFilePath());
        return new FileDownload(path, resource.getOriginalFileName(), resource.getContentType());
    }

    private StudentScope currentStudentScope(Long subjectId) {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication is required.");
        }
        User student = userRepository.findByUsername(authentication.getName())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authenticated account not found."));
        boolean isStudent = student.getRoles() != null && student.getRoles().stream()
                .anyMatch(role -> role.getName() == RoleName.ROLE_STUDENT);
        if (!isStudent) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only students can access published learning resources.");
        AcademicYear year = academicYearRepository.findByActiveTrue()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "No active academic year found."));
        StudentEnrollment enrollment = studentEnrollmentRepository
                .findByStudentAndAcademicYearAndActiveTrue(student, year)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Active student enrollment not found."));
        if (enrollment.getGrade().getSubjects() == null || enrollment.getGrade().getSubjects().stream()
                .noneMatch(subject -> subject.getId().equals(subjectId))) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "This subject is not part of your active enrollment.");
        }
        return new StudentScope(year, enrollment.getGrade(), enrollment.getSection());
    }

    private record StudentScope(AcademicYear academicYear, Grade grade, Section section) {}

    public record StudentResourceResponse(Long id, String unitTitle, String title, String description,
            String resourceType, String originalFileName, String contentType, String externalUrl,
            String facultyName, Instant publishedAt) {}

    private boolean isDescendantOf(SyllabusTopic candidate, SyllabusTopic unit) {
        SyllabusTopic parent = candidate.getParent();
        while (parent != null) {
            if (Objects.equals(parent.getId(), unit.getId())) return true;
            parent = parent.getParent();
        }
        return false;
    }

    private String unitKey(SyllabusTopic unit) {
        String identity = (unit.getDisplayNumber() == null ? "" : unit.getDisplayNumber().trim().toLowerCase(Locale.ROOT))
                + "|" + unit.getTitle().trim().toLowerCase(Locale.ROOT).replaceAll("\\s+", " ");
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(identity.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception ex) {
            throw new IllegalStateException("Could not create the syllabus unit identity.", ex);
        }
    }

    private Syllabus ownedSyllabus(Long id, User faculty) {
        return syllabusRepository.findByIdAndFacultyId(id, faculty.getId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Syllabus not found."));
    }

    private SyllabusTopic ownedUnit(Long unitId, Long syllabusId, User faculty) {
        SyllabusTopic unit = topicRepository.findByIdAndSyllabusFacultyId(unitId, faculty.getId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Syllabus unit not found."));
        if (!unit.getSyllabus().getId().equals(syllabusId) || !"SECTION".equalsIgnoreCase(unit.getNodeType())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Select a valid unit or module heading.");
        }
        return unit;
    }

    private LearningResource ownedResource(Long id, User faculty) {
        return resourceRepository.findByIdAndFacultyId(id, faculty.getId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Learning resource not found."));
    }

    private void validateAssignment(User faculty, Syllabus syllabus) {
        if (!assignmentRepository.existsByFaculty_IdAndAcademicYear_IdAndGrade_IdAndSubject_IdAndSection_Id(
                faculty.getId(), syllabus.getAcademicYear().getId(), syllabus.getGrade().getId(),
                syllabus.getSubject().getId(), syllabus.getSection().getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You are not assigned to this class and subject.");
        }
    }

    private User currentFaculty() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication is required.");
        }
        User user = userRepository.findByUsername(authentication.getName())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authenticated account not found."));
        boolean faculty = user.getRoles() != null && user.getRoles().stream()
                .anyMatch(role -> role.getName() == RoleName.ROLE_FACULTY);
        if (!faculty) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only faculty members can manage learning resources.");
        return user;
    }

    private void validateText(String title, String description) {
        if (title == null || title.isBlank() || title.trim().length() > 200) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Title is required and must be 200 characters or fewer.");
        }
        if (description != null && description.length() > 2000) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Description must be 2,000 characters or fewer.");
        }
    }

    private String cleanDescription(String description) {
        return description == null || description.isBlank() ? null : description.trim();
    }

    private String validateUrl(String supplied) {
        try {
            URI uri = URI.create(supplied == null ? "" : supplied.trim());
            String scheme = uri.getScheme();
            if (!uri.isAbsolute() || uri.getHost() == null
                    || !("https".equalsIgnoreCase(scheme) || "http".equalsIgnoreCase(scheme))) {
                throw new IllegalArgumentException();
            }
            return uri.toASCIIString();
        } catch (RuntimeException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Enter a valid HTTP or HTTPS resource link.");
        }
    }

    @Transactional(readOnly = true)
    public FileDownload getFileForFaculty(Long resourceId) {
        User faculty = currentFaculty();
        LearningResource resource = resourceRepository.findById(resourceId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Learning resource not found."));
        validateAssignment(faculty, resource.getSyllabus());
        if (!"FILE".equalsIgnoreCase(resource.getResourceType())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "This learning resource is an external link.");
        }
        Path path = storageService.resolve(resource.getFilePath());
        return new FileDownload(path, resource.getOriginalFileName(), resource.getContentType());
    }

    private ResourceResponse toResponse(LearningResource resource) {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        boolean owned = authentication != null && authentication.isAuthenticated()
                && resource.getFaculty().getUsername().equals(authentication.getName());
        return new ResourceResponse(resource.getId(), resource.getSyllabus().getId(),
                resource.getUnitKey(), resource.getUnitTitle(), resource.getTitle(),
                resource.getDescription(), resource.getResourceType(), resource.getStatus(),
                resource.getOriginalFileName(), resource.getContentType(), resource.getFileSize(),
                resource.getExternalUrl(), resource.getFaculty().getId(),
                resource.getFaculty().getFullName(), owned, resource.getPublishedAt(),
                resource.getCreatedAt(), resource.getUpdatedAt());
    }

    public record FileDownload(Path path, String originalName, String contentType) {}
    public record ResourceResponse(Long id, Long syllabusId, String unitKey, String unitTitle,
            String title, String description, String resourceType, String status,
            String originalFileName, String contentType, Long fileSize, String externalUrl,
            Long facultyId, String facultyName, boolean ownedByCurrentFaculty,
            Instant publishedAt, Instant createdAt, Instant updatedAt) {}
}
