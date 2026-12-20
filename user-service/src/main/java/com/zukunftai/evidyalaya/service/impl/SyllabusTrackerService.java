package com.zukunftai.evidyalaya.service.impl;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.zukunftai.evidyalaya.database.*;
import com.zukunftai.evidyalaya.repository.*;
import com.zukunftai.evidyalaya.service.ActivityFeedService;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

import java.io.IOException;
import java.nio.file.*;
import java.time.Instant;
import java.time.LocalDate;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
public class SyllabusTrackerService {
    private static final long MAX_FILE_BYTES = 25L * 1024 * 1024;

    private final SyllabusRepository syllabusRepository;
    private final SyllabusTopicRepository topicRepository;
    private final SyllabusActivityHistoryRepository historyRepository;
    private final AcademicYearRepository academicYearRepository;
    private final GradeRepository gradeRepository;
    private final SectionRepository sectionRepository;
    private final SubjectRepository subjectRepository;
    private final UserRepository userRepository;
    private final FacultyGradeAssignmentRepository facultyGradeAssignmentRepository;
    private final StudentEnrollmentRepository studentEnrollmentRepository;
    private final TimetableRepository timetableRepository;
    private final ObjectMapper objectMapper;
    private final Path storageRoot;
    private final ActivityFeedService activityFeedService;

    public SyllabusTrackerService(
            SyllabusRepository syllabusRepository,
            SyllabusTopicRepository topicRepository,
            SyllabusActivityHistoryRepository historyRepository,
            AcademicYearRepository academicYearRepository,
            GradeRepository gradeRepository,
            SectionRepository sectionRepository,
            SubjectRepository subjectRepository,
            UserRepository userRepository,
            FacultyGradeAssignmentRepository facultyGradeAssignmentRepository,
            StudentEnrollmentRepository studentEnrollmentRepository,
            TimetableRepository timetableRepository,
            ObjectMapper objectMapper,
            ActivityFeedService activityFeedService,
            @Value("${app.syllabus-storage-dir:uploads/syllabuses}") String storageDirectory) {
        this.syllabusRepository = syllabusRepository;
        this.topicRepository = topicRepository;
        this.historyRepository = historyRepository;
        this.academicYearRepository = academicYearRepository;
        this.gradeRepository = gradeRepository;
        this.sectionRepository = sectionRepository;
        this.subjectRepository = subjectRepository;
        this.userRepository = userRepository;
        this.facultyGradeAssignmentRepository = facultyGradeAssignmentRepository;
        this.studentEnrollmentRepository = studentEnrollmentRepository;
        this.timetableRepository = timetableRepository;
        this.objectMapper = objectMapper;
        this.activityFeedService = activityFeedService;
        this.storageRoot = Paths.get(storageDirectory).toAbsolutePath().normalize();
    }

    public ImportPreview preview(MultipartFile file) {
        List<ImportNode> nodes = extractStructure(extractPdfText(file));
        int count = (int) nodes.stream().filter(node -> !"SECTION".equals(node.nodeType())).count();
        List<String> warnings = new ArrayList<>();
        if (nodes.isEmpty()) {
            warnings.add("No clear headings or numbered topics were detected. You can build the syllabus structure manually.");
        } else if (nodes.stream().noneMatch(node -> "SECTION".equals(node.nodeType()))) {
            warnings.add("No unit or chapter headings were detected. Review the extracted topic grouping before saving.");
        }
        warnings.add("Check the original numbering and nesting before saving. Complex PDF layouts may need manual corrections.");
        return new ImportPreview(file.getOriginalFilename(), count, nodes, warnings);
    }

    @Transactional
    public SyllabusResponse getForAssignment(Long academicYearId, Long gradeId, Long sectionId, Long subjectId) {
        User faculty = currentFaculty();
        validateTeachingAssignment(faculty, academicYearId, gradeId, sectionId, subjectId);
        Optional<Syllabus> exact = syllabusRepository
                .findByAcademicYearIdAndGradeIdAndSectionIdAndSubjectIdAndFacultyId(
                        academicYearId, gradeId, sectionId, subjectId, faculty.getId());
        List<Syllabus> shared = syllabusRepository
                .findByAcademicYearIdAndGradeIdAndSubjectIdOrderByUpdatedAtDesc(
                        academicYearId, gradeId, subjectId);
        if (exact.isPresent()) {
            Syllabus current = exact.get();
            if (!shared.isEmpty() && !shared.get(0).getId().equals(current.getId())
                    && shared.get(0).getUpdatedAt().isAfter(current.getUpdatedAt())) {
                synchronizeSyllabusContent(shared.get(0), current);
            }
            return toResponse(current);
        }
        if (shared.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND,
                    "No syllabus has been uploaded for this subject and grade yet.");
        }

        Syllabus copied = copySyllabusForAssignment(shared.get(0), academicYearId, gradeId,
                sectionId, subjectId, faculty);
        return toResponse(copied);
    }

    /**
     * Read-only syllabus access for the authenticated student's active enrollment.
     * The subject, section, academic year and teaching faculty are derived server-side.
     */
    @Transactional(readOnly = true)
    public SyllabusResponse getForStudent(Long subjectId) {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication is required.");
        }
        User student = userRepository.findByUsername(authentication.getName())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Authenticated student account not found."));
        boolean isStudent = student.getRoles() != null && student.getRoles().stream()
                .anyMatch(role -> role.getName() == RoleName.ROLE_STUDENT);
        if (!isStudent) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only students can view their syllabus tracker.");
        }

        AcademicYear academicYear = academicYearRepository.findByActiveTrue()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "No active academic year found."));
        StudentEnrollment enrollment = studentEnrollmentRepository
                .findByStudentAndAcademicYearAndActiveTrue(student, academicYear)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,
                        "You are not enrolled in the active academic year."));

        Grade grade = enrollment.getGrade();
        Section section = enrollment.getSection();
        Subject subject = subjectRepository.findById(subjectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Subject not found."));
        boolean belongsToGrade = grade.getSubjects() != null && grade.getSubjects().stream()
                .anyMatch(assigned -> assigned.getId().equals(subjectId));
        if (!belongsToGrade || !subject.isActive()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "This subject is not available in your current enrollment.");
        }

        List<FacultyGradeAssignment> assignments = facultyGradeAssignmentRepository
                .findByAcademicYearAndGradeAndSubject(academicYear, grade, subject)
                .stream()
                .filter(assignment -> assignment.getSection().getId().equals(section.getId()))
                .toList();
        if (assignments.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND,
                    "No faculty is assigned to this subject for your section yet.");
        }

        // Faculty syllabuses are stored per Faculty Grade Assignment. Resolve
        // the syllabus from those exact section assignments rather than from
        // approved timetable slots, which are not the source of syllabus ownership.
        List<Syllabus> availableSyllabuses = assignments.stream()
                .map(assignment -> syllabusRepository
                        .findByAcademicYearIdAndGradeIdAndSectionIdAndSubjectIdAndFacultyId(
                                academicYear.getId(), grade.getId(), section.getId(),
                                subjectId, assignment.getFaculty().getId())
                        .orElse(null))
                .filter(Objects::nonNull)
                .toList();
        if (availableSyllabuses.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND,
                    "Your assigned faculty has not uploaded a syllabus for this subject yet.");
        }
        return toStudentResponse(availableSyllabuses);
    }

    /**
     * Multiple faculty assignments share one student-facing syllabus tree.
     * Keep each logical topic once and mark it complete when at least one
     * assigned faculty has recorded completion for that same topic.
     */
    private SyllabusResponse toStudentResponse(List<Syllabus> syllabuses) {
        Syllabus primary = syllabuses.get(0);
        List<List<SyllabusTopic>> topicLists = syllabuses.stream()
                .map(syllabus -> topicRepository.findBySyllabusIdOrderByPositionAsc(syllabus.getId()))
                .toList();
        List<Map<String, SyllabusTopic>> indexed = topicLists.stream().map(items -> {
            Map<String, SyllabusTopic> map = new LinkedHashMap<>();
            for (SyllabusTopic item : items) map.putIfAbsent(topicTreeIdentity(item), item);
            return map;
        }).toList();

        List<TopicResponse> responses = new ArrayList<>();
        int total = 0;
        int completed = 0;
        for (SyllabusTopic topic : topicLists.get(0)) {
            List<SyllabusTopic> matches = indexed.stream()
                    .map(map -> map.get(topicTreeIdentity(topic)))
                    .filter(Objects::nonNull)
                    .toList();
            boolean isCompleted = matches.stream().anyMatch(SyllabusTopic::isCompleted);
            Instant completedAt = matches.stream().filter(SyllabusTopic::isCompleted)
                    .map(SyllabusTopic::getCompletedAt).filter(Objects::nonNull)
                    .min(Instant::compareTo).orElse(null);
            String remarks = matches.stream().filter(SyllabusTopic::isCompleted)
                    .map(SyllabusTopic::getRemarks).filter(value -> value != null && !value.isBlank())
                    .findFirst().orElse(null);
            responses.add(new TopicResponse(topic.getId(), topic.getTitle(), topic.getPosition(),
                    isCompleted, completedAt, remarks, topic.getNodeType(), topic.getDisplayNumber(),
                    topic.getParent() == null ? null : topic.getParent().getId()));
            if (!"SECTION".equals(topic.getNodeType())) {
                total++;
                if (isCompleted) completed++;
            }
        }
        return new SyllabusResponse(primary.getId(), primary.getAcademicYear().getId(),
                primary.getAcademicYear().getName(), primary.getGrade().getId(), primary.getGrade().getName(),
                primary.getSection().getId(), primary.getSection().getName(), primary.getSubject().getId(),
                primary.getSubject().getName(), primary.getSubject().getCode(), primary.getSourceName(),
                primary.getSourceSize(), primary.getStartDate(), primary.getEndDate(),
                total, completed, responses, readMilestones(primary));
    }

    private String topicTreeIdentity(SyllabusTopic topic) {
        Deque<String> path = new ArrayDeque<>();
        SyllabusTopic current = topic;
        while (current != null) {
            path.addFirst(topicIdentityKey(current.getNodeType(), current.getTitle()));
            current = current.getParent();
        }
        return String.join("/", path);
    }

    @Transactional
    public SyllabusResponse saveOrReplace(
            Long academicYearId, Long gradeId, Long sectionId, Long subjectId,
            MultipartFile file, String topicsJson, boolean resetProgress) {
        User faculty = currentFaculty();
        validateTeachingAssignment(faculty, academicYearId, gradeId, sectionId, subjectId);
        validatePdf(file);

        List<ImportNode> nodes;
        try {
            nodes = objectMapper.readValue(topicsJson, new TypeReference<List<ImportNode>>() {});
        } catch (Exception ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The reviewed syllabus structure is invalid.");
        }
        if (nodes == null) nodes = List.of();
        if (nodes.size() > 750) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A syllabus can contain at most 750 structure items.");
        if (nodes.stream().anyMatch(node -> node == null || node.title() == null || node.title().trim().isBlank())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Remove empty syllabus items before saving.");
        }
        if (nodes.isEmpty() || nodes.stream().noneMatch(node -> !"SECTION".equalsIgnoreCase(node.nodeType()))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Add at least one topic before saving the syllabus.");
        }

        AcademicYear year = academicYearRepository.findById(academicYearId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Academic year not found."));
        Grade grade = gradeRepository.findById(gradeId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Grade not found."));
        Section section = sectionRepository.findById(sectionId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Section not found."));
        Subject subject = subjectRepository.findById(subjectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Subject not found."));
        if (!grade.getAcademicYear().getId().equals(year.getId()) || !section.getGrade().getId().equals(grade.getId())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The selected grade and section do not belong to this academic year.");
        }

        String originalName = safeName(file.getOriginalFilename());
        String storedName = UUID.randomUUID() + ".pdf";
        Path destination = storageRoot.resolve(storedName).normalize();
        if (!destination.startsWith(storageRoot)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid syllabus file path.");
        try {
            Files.createDirectories(storageRoot);
            try (var input = file.getInputStream()) { Files.copy(input, destination); }
        } catch (IOException ex) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Could not store the syllabus file.", ex);
        }

        try {
            List<FacultyGradeAssignment> assignments = facultyGradeAssignmentRepository
                    .findByAcademicYearAndGradeAndSubject(year, grade, subject);
            if (assignments.isEmpty()) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                        "No Faculty section assignments exist for this subject and grade.");
            }

            Set<String> oldPaths = new LinkedHashSet<>();
            Syllabus scheduleSource = syllabusRepository
                    .findByAcademicYearIdAndGradeIdAndSubjectIdOrderByUpdatedAtDesc(year.getId(), grade.getId(), subject.getId())
                    .stream().findFirst().orElse(null);
            Syllabus responseSyllabus = null;
            for (FacultyGradeAssignment assignment : assignments) {
                Syllabus saved = saveSyllabusForAssignment(
                        assignment, nodes, resetProgress, storedName, originalName, file.getSize(), oldPaths, scheduleSource);
                if (assignment.getFaculty().getId().equals(faculty.getId())
                        && assignment.getSection().getId().equals(sectionId)) {
                    responseSyllabus = saved;
                }
            }
            if (responseSyllabus == null) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                        "Your Faculty section assignment could not be found for this subject and grade.");
            }

            for (String oldPath : oldPaths) {
                if (oldPath.equals(storedName) || syllabusRepository.existsBySourcePath(oldPath)) continue;
                Path oldFile = storageRoot.resolve(oldPath).normalize();
                if (oldFile.startsWith(storageRoot)) {
                    TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                        @Override public void afterCommit() { deleteQuietly(oldFile); }
                    });
                }
            }
            return toResponse(responseSyllabus);
        } catch (RuntimeException ex) {
            deleteQuietly(destination);
            throw ex;
        }
    }

    @Transactional
    public SyllabusResponse updateSchedule(Long academicYearId, Long gradeId, Long sectionId, Long subjectId,
                                            LocalDate startDate, LocalDate endDate) {
        User faculty = currentFaculty();
        validateTeachingAssignment(faculty, academicYearId, gradeId, sectionId, subjectId);
        if ((startDate == null) != (endDate == null)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Provide both schedule dates or leave both empty.");
        }
        if (startDate != null && endDate.isBefore(startDate)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Syllabus end date cannot be before its start date.");
        }
        List<Syllabus> syllabuses = syllabusRepository
                .findByAcademicYearIdAndGradeIdAndSubjectIdOrderByUpdatedAtDesc(academicYearId, gradeId, subjectId);
        if (syllabuses.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Upload a syllabus before setting its schedule.");
        }
        if (startDate == null) {
            syllabuses.forEach(item -> item.setMilestonesJson("[]"));
        } else {
            for (Syllabus item : syllabuses) {
                for (MilestoneRequest milestone : readMilestoneRequests(item)) {
                    if (milestone.targetDate() == null || milestone.targetDate().isBefore(startDate)
                            || milestone.targetDate().isAfter(endDate)) {
                        throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                                "The new schedule excludes one or more saved milestone dates. Update the milestone plan first, or choose a wider schedule.");
                    }
                }
            }
        }
        Instant now = Instant.now();
        syllabuses.forEach(item -> {
            item.setStartDate(startDate);
            item.setEndDate(endDate);
            item.setUpdatedAt(now);
        });
        syllabusRepository.saveAll(syllabuses);
        Syllabus response = syllabuses.stream()
                .filter(item -> item.getFaculty().getId().equals(faculty.getId())
                        && item.getSection().getId().equals(sectionId))
                .findFirst().orElse(syllabuses.get(0));
        return toResponse(response);
    }

    @Transactional
    public List<MilestoneResponse> updateMilestones(Long academicYearId, Long gradeId, Long sectionId,
                                                     Long subjectId, List<MilestoneRequest> requests) {
        User faculty = currentFaculty();
        validateTeachingAssignment(faculty, academicYearId, gradeId, sectionId, subjectId);
        Syllabus current = syllabusRepository
                .findByAcademicYearIdAndGradeIdAndSectionIdAndSubjectIdAndFacultyId(
                        academicYearId, gradeId, sectionId, subjectId, faculty.getId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Upload a syllabus before managing milestones."));
        if (current.getStartDate() == null || current.getEndDate() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Set the shared syllabus start and end dates before adding milestones.");
        }
        List<SyllabusTopic> sections = topicRepository.findBySyllabusIdOrderByPositionAsc(current.getId()).stream()
                .filter(topic -> "SECTION".equals(topic.getNodeType())).toList();
        if (sections.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Add unit or chapter headings to the syllabus before managing milestones.");
        }
        Map<String, SyllabusTopic> validUnits = new LinkedHashMap<>();
        for (SyllabusTopic section : sections) validUnits.put(milestoneKey(section.getDisplayNumber(), section.getTitle()), section);
        List<MilestoneRequest> safeRequests = requests == null ? List.of() : requests;
        if (safeRequests.size() != validUnits.size()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Set a target date for every unit or chapter.");
        }
        Map<String, LocalDate> dates = new HashMap<>();
        for (MilestoneRequest request : safeRequests) {
            if (request == null || request.key() == null || !validUnits.containsKey(request.key())
                    || request.targetDate() == null || dates.put(request.key(), request.targetDate()) != null) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Each syllabus unit must have one valid target date.");
            }
            if (request.targetDate().isBefore(current.getStartDate()) || request.targetDate().isAfter(current.getEndDate())) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Milestone dates must fall within the shared syllabus schedule.");
            }
        }
        LocalDate previous = null;
        List<MilestoneResponse> result = new ArrayList<>();
        for (SyllabusTopic section : sections) {
            String key = milestoneKey(section.getDisplayNumber(), section.getTitle());
            LocalDate target = dates.get(key);
            if (previous != null && target.isBefore(previous)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Milestone target dates must be in chronological order.");
            }
            previous = target;
            result.add(new MilestoneResponse(key, section.getTitle(), section.getDisplayNumber(), target));
        }
        try {
            String json = objectMapper.writeValueAsString(result.stream()
                    .map(item -> new MilestoneRequest(item.key(), item.title(), item.targetDate())).toList());
            List<Syllabus> shared = syllabusRepository
                    .findByAcademicYearIdAndGradeIdAndSubjectIdOrderByUpdatedAtDesc(academicYearId, gradeId, subjectId);
            Instant now = Instant.now();
            shared.forEach(item -> { item.setMilestonesJson(json); item.setUpdatedAt(now); });
            syllabusRepository.saveAll(shared);
        } catch (Exception ex) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Could not save syllabus milestones.", ex);
        }
        return result;
    }

    private String milestoneKey(String numbering, String title) {
        return normalize((numbering == null ? "" : numbering) + "|" + title);
    }

    private List<MilestoneRequest> readMilestoneRequests(Syllabus syllabus) {
        if (syllabus.getMilestonesJson() == null || syllabus.getMilestonesJson().isBlank()) return List.of();
        try {
            return objectMapper.readValue(syllabus.getMilestonesJson(), new TypeReference<List<MilestoneRequest>>() {});
        } catch (Exception ignored) {
            return List.of();
        }
    }

    private List<MilestoneResponse> readMilestones(Syllabus syllabus) {
        return readMilestoneRequests(syllabus).stream()
                .map(item -> new MilestoneResponse(item.key(), item.title(), null, item.targetDate())).toList();
    }

    @Transactional
    public void removeForAssignment(Long academicYearId, Long gradeId, Long sectionId, Long subjectId) {
        User faculty = currentFaculty();
        validateTeachingAssignment(faculty, academicYearId, gradeId, sectionId, subjectId);

        List<Syllabus> sharedSyllabuses = syllabusRepository
                .findByAcademicYearIdAndGradeIdAndSubjectIdOrderByUpdatedAtDesc(
                        academicYearId, gradeId, subjectId);
        if (sharedSyllabuses.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND,
                    "No syllabus exists for this subject and grade.");
        }

        Set<String> storedPaths = new LinkedHashSet<>();
        for (Syllabus syllabus : sharedSyllabuses) {
            storedPaths.add(syllabus.getSourcePath());
            topicRepository.deleteBySyllabusId(syllabus.getId());
        }
        syllabusRepository.deleteAll(sharedSyllabuses);

        for (String storedPath : storedPaths) {
            if (syllabusRepository.existsBySourcePath(storedPath)) continue;
            Path storedFile = storageRoot.resolve(storedPath).normalize();
            if (storedFile.startsWith(storageRoot)) {
                TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                    @Override public void afterCommit() { deleteQuietly(storedFile); }
                });
            }
        }
    }

    private Syllabus saveSyllabusForAssignment(
            FacultyGradeAssignment assignment, List<ImportNode> nodes, boolean resetProgress,
            String storedName, String originalName, long fileSize, Set<String> oldPaths, Syllabus scheduleSource) {
        Long yearId = assignment.getAcademicYear().getId();
        Long gradeId = assignment.getGrade().getId();
        Long sectionId = assignment.getSection().getId();
        Long subjectId = assignment.getSubject().getId();
        Long facultyId = assignment.getFaculty().getId();

        Optional<Syllabus> existing = syllabusRepository
                .findByAcademicYearIdAndGradeIdAndSectionIdAndSubjectIdAndFacultyId(
                        yearId, gradeId, sectionId, subjectId, facultyId);
        Map<String, CompletionRecord> previousCompletion = new HashMap<>();
        Instant now = Instant.now();
        Syllabus syllabus;
        if (existing.isPresent()) {
            syllabus = existing.get();
            oldPaths.add(syllabus.getSourcePath());
            if (!resetProgress) {
                topicRepository.findBySyllabusIdOrderByPositionAsc(syllabus.getId()).stream()
                        .filter(item -> !"SECTION".equals(item.getNodeType()))
                        .filter(SyllabusTopic::isCompleted)
                        .forEach(item -> previousCompletion.put(
                                item.getNodeType() + "|" + normalize(item.getTitle()),
                                new CompletionRecord(item.getCompletedAt(), item.getRemarks())));
            }
            topicRepository.deleteBySyllabusId(syllabus.getId());
            // Execute the deletes before inserting replacement rows at positions starting from 1.
            topicRepository.flush();
        } else {
            syllabus = Syllabus.builder()
                    .academicYear(assignment.getAcademicYear()).grade(assignment.getGrade())
                    .section(assignment.getSection()).subject(assignment.getSubject())
                    .faculty(assignment.getFaculty())
                    .startDate(scheduleSource == null ? null : scheduleSource.getStartDate())
                    .endDate(scheduleSource == null ? null : scheduleSource.getEndDate())
                    .createdAt(now).build();
        }

        if (scheduleSource != null) {
            syllabus.setStartDate(scheduleSource.getStartDate());
            syllabus.setEndDate(scheduleSource.getEndDate());
            Set<String> currentUnitKeys = new HashSet<>();
            for (ImportNode node : nodes) {
                if ("SECTION".equalsIgnoreCase(node.nodeType())) {
                    currentUnitKeys.add(milestoneKey(node.numbering(), node.title()));
                }
            }
            try {
                List<MilestoneRequest> retained = readMilestoneRequests(scheduleSource).stream()
                        .filter(item -> currentUnitKeys.contains(item.key())).toList();
                syllabus.setMilestonesJson(objectMapper.writeValueAsString(retained));
            } catch (Exception ex) {
                throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Could not preserve matching syllabus milestones.", ex);
            }
        }
        syllabus.setSourcePath(storedName);
        syllabus.setSourceName(originalName);
        syllabus.setSourceContentType("application/pdf");
        syllabus.setSourceSize(fileSize);
        syllabus.setUpdatedAt(now);
        Syllabus saved = syllabusRepository.save(syllabus);

        List<SyllabusTopic> savedNodes = new ArrayList<>();
        for (int i = 0; i < nodes.size(); i++) {
            ImportNode node = nodes.get(i);
            String nodeType = normalizeNodeType(node.nodeType());
            SyllabusTopic parent = null;
            if (node.parentIndex() != null) {
                int parentIndex = node.parentIndex();
                if (parentIndex < 0 || parentIndex >= i) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Each syllabus item must follow its parent.");
                }
                parent = savedNodes.get(parentIndex);
                boolean validParent = ("TOPIC".equals(nodeType) && "SECTION".equals(parent.getNodeType()))
                        || ("SUBTOPIC".equals(nodeType) && "TOPIC".equals(parent.getNodeType()));
                if (!validParent) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "The syllabus contains an invalid heading/topic relationship.");
            } else if ("SUBTOPIC".equals(nodeType)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Every subtopic must belong to a main topic.");
            }

            String title = node.title().trim();
            CompletionRecord previous = resetProgress ? null
                    : previousCompletion.get(nodeType + "|" + normalize(title));
            boolean completed = previous != null && !"SECTION".equals(nodeType);
            SyllabusTopic entity = SyllabusTopic.builder()
                    .syllabus(saved).title(title).position(i + 1).nodeType(nodeType)
                    .displayNumber(cleanNumber(node.numbering())).parent(parent)
                    .completed(completed)
                    .completedAt(completed ? previous.completedAt() : null)
                    .remarks(completed ? previous.remarks() : null)
                    .createdAt(now).updatedAt(now).build();
            savedNodes.add(topicRepository.save(entity));
        }
        return saved;
    }

    private void synchronizeSyllabusContent(Syllabus source, Syllabus target) {
        Map<String, CompletionRecord> previousCompletion = new HashMap<>();
        topicRepository.findBySyllabusIdOrderByPositionAsc(target.getId()).stream()
                .filter(item -> !"SECTION".equals(item.getNodeType()))
                .filter(SyllabusTopic::isCompleted)
                .forEach(item -> previousCompletion.put(
                        item.getNodeType() + "|" + normalize(item.getTitle()),
                        new CompletionRecord(item.getCompletedAt(), item.getRemarks())));
        topicRepository.deleteBySyllabusId(target.getId());
        // Flush deletes before copying source rows to avoid the unique (syllabus_id, position) conflict.
        topicRepository.flush();

        Instant now = Instant.now();
        target.setSourcePath(source.getSourcePath());
        target.setSourceName(source.getSourceName());
        target.setSourceContentType(source.getSourceContentType());
        target.setSourceSize(source.getSourceSize());
        target.setStartDate(source.getStartDate());
        target.setEndDate(source.getEndDate());
        target.setMilestonesJson(source.getMilestonesJson());
        target.setUpdatedAt(now);
        syllabusRepository.save(target);

        Map<Long, SyllabusTopic> copiedTopics = new HashMap<>();
        for (SyllabusTopic sourceTopic : topicRepository.findBySyllabusIdOrderByPositionAsc(source.getId())) {
            SyllabusTopic copiedParent = sourceTopic.getParent() == null
                    ? null : copiedTopics.get(sourceTopic.getParent().getId());
            CompletionRecord previous = previousCompletion.get(
                    sourceTopic.getNodeType() + "|" + normalize(sourceTopic.getTitle()));
            boolean completed = previous != null && !"SECTION".equals(sourceTopic.getNodeType());
            SyllabusTopic copiedTopic = topicRepository.save(SyllabusTopic.builder()
                    .syllabus(target).title(sourceTopic.getTitle()).position(sourceTopic.getPosition())
                    .nodeType(sourceTopic.getNodeType()).displayNumber(sourceTopic.getDisplayNumber())
                    .parent(copiedParent).completed(completed)
                    .completedAt(completed ? previous.completedAt() : null)
                    .remarks(completed ? previous.remarks() : null)
                    .createdAt(now).updatedAt(now).build());
            copiedTopics.put(sourceTopic.getId(), copiedTopic);
        }
    }

    private Syllabus copySyllabusForAssignment(
            Syllabus source, Long yearId, Long gradeId, Long sectionId, Long subjectId, User faculty) {
        AcademicYear year = academicYearRepository.findById(yearId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Academic year not found."));
        Grade grade = gradeRepository.findById(gradeId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Grade not found."));
        Section section = sectionRepository.findById(sectionId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Section not found."));
        Subject subject = subjectRepository.findById(subjectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Subject not found."));
        Instant now = Instant.now();
        Syllabus copied = syllabusRepository.save(Syllabus.builder()
                .academicYear(year).grade(grade).section(section).subject(subject).faculty(faculty)
                .sourcePath(source.getSourcePath()).sourceName(source.getSourceName())
                .sourceContentType(source.getSourceContentType()).sourceSize(source.getSourceSize())
                .startDate(source.getStartDate()).endDate(source.getEndDate())
                .milestonesJson(source.getMilestonesJson())
                .createdAt(now).updatedAt(now).build());

        Map<Long, SyllabusTopic> copiedTopics = new HashMap<>();
        for (SyllabusTopic sourceTopic : topicRepository.findBySyllabusIdOrderByPositionAsc(source.getId())) {
            SyllabusTopic copiedParent = sourceTopic.getParent() == null
                    ? null : copiedTopics.get(sourceTopic.getParent().getId());
            SyllabusTopic copiedTopic = topicRepository.save(SyllabusTopic.builder()
                    .syllabus(copied).title(sourceTopic.getTitle()).position(sourceTopic.getPosition())
                    .nodeType(sourceTopic.getNodeType()).displayNumber(sourceTopic.getDisplayNumber())
                    .parent(copiedParent).completed(false).completedAt(null)
                    .createdAt(now).updatedAt(now).build());
            copiedTopics.put(sourceTopic.getId(), copiedTopic);
        }
        return copied;
    }

    @Transactional
    public TopicResponse setTopicCompletion(Long topicId, boolean completed, String remarks) {
        User faculty = currentFaculty();
        SyllabusTopic topic = topicRepository.findByIdAndSyllabusFacultyId(topicId, faculty.getId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Syllabus item not found."));
        Syllabus syllabus = topic.getSyllabus();
        validateTeachingAssignment(faculty, syllabus.getAcademicYear().getId(), syllabus.getGrade().getId(),
                syllabus.getSection().getId(), syllabus.getSubject().getId());
        if ("SECTION".equals(topic.getNodeType())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Section headings cannot be marked as completed.");
        }
        String safeRemarks = remarks == null ? null : remarks.trim();
        if (safeRemarks != null && safeRemarks.length() > 2000) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Remarks must be 2,000 characters or fewer.");
        }
        if (safeRemarks != null && safeRemarks.isBlank()) safeRemarks = null;

        boolean previousCompleted = topic.isCompleted();
        String previousRemarks = topic.getRemarks();
        String actionType = null;
        if (!previousCompleted && completed) {
            actionType = "COMPLETED";
        } else if (previousCompleted && !completed) {
            actionType = "REOPENED";
        } else if (previousCompleted && completed && !Objects.equals(previousRemarks, safeRemarks)) {
            actionType = "REMARKS_UPDATED";
        }

        Instant now = Instant.now();
        if (completed) {
            if (!previousCompleted) topic.setCompletedAt(now);
            topic.setCompleted(true);
            topic.setRemarks(safeRemarks);
        } else {
            topic.setCompleted(false);
            topic.setCompletedAt(null);
            topic.setRemarks(null);
        }
        topic.setUpdatedAt(now);
        SyllabusTopic saved = topicRepository.save(topic);

        if (actionType != null) {
            String identityKey = topicIdentityKey(topic.getNodeType(), topic.getTitle());
            historyRepository.save(SyllabusActivityHistory.builder()
                    .facultyId(faculty.getId())
                    .facultyName(faculty.getFullName() == null || faculty.getFullName().isBlank()
                            ? faculty.getUsername() : faculty.getFullName())
                    .syllabusId(syllabus.getId())
                    .topicId(topic.getId())
                    .academicYearId(syllabus.getAcademicYear().getId())
                    .academicYearName(syllabus.getAcademicYear().getName())
                    .gradeId(syllabus.getGrade().getId())
                    .gradeName(syllabus.getGrade().getName())
                    .sectionId(syllabus.getSection().getId())
                    .sectionName(syllabus.getSection().getName())
                    .subjectId(syllabus.getSubject().getId())
                    .subjectName(syllabus.getSubject().getName())
                    .topicIdentityKey(identityKey)
                    .unitTitle(findUnitTitle(topic))
                    .topicTitle(topic.getTitle())
                    .topicNumbering(topic.getDisplayNumber())
                    .topicNodeType(topic.getNodeType())
                    .actionType(actionType)
                    .previousCompleted(previousCompleted)
                    .newCompleted(topic.isCompleted())
                    .previousRemarks(previousRemarks)
                    .newRemarks(topic.getRemarks())
                    .occurredAt(now)
                    .build());
            activityFeedService.record("SYLLABUS_PROGRESS_UPDATED", "Syllabus progress updated",
                    faculty.getFullName() + " " + actionType.toLowerCase().replace('_', ' ')
                            + " \"" + topic.getTitle() + "\" in " + syllabus.getSubject().getName()
                            + " · Grade " + syllabus.getGrade().getName() + " " + syllabus.getSection().getName() + ".",
                    "/courses", List.of(faculty));
        }
        return toTopicResponse(saved);
    }

    @Transactional(readOnly = true)
    public SyllabusHistoryPage getAssignmentHistory(Long academicYearId, Long gradeId,
            Long sectionId, Long subjectId, int page, int size, String sortDirection) {
        User faculty = currentFaculty();
        validateTeachingAssignment(faculty, academicYearId, gradeId, sectionId, subjectId);
        int safePage = Math.max(0, page);
        int safeSize = Math.max(1, Math.min(size, 50));
        Sort.Direction direction = "DESC".equalsIgnoreCase(sortDirection)
                ? Sort.Direction.DESC : Sort.Direction.ASC;
        Pageable pageable = PageRequest.of(safePage, safeSize,
                Sort.by(new Sort.Order(direction, "occurredAt"), new Sort.Order(direction, "id")));
        Page<SyllabusActivityHistory> history = historyRepository
                .findByFacultyIdAndAcademicYearIdAndGradeIdAndSectionIdAndSubjectId(
                        faculty.getId(), academicYearId, gradeId, sectionId, subjectId, pageable);
        return toHistoryPage(history);
    }

    @Transactional(readOnly = true)
    public SyllabusHistoryPage getTopicHistory(Long topicId, int page, int size) {
        User faculty = currentFaculty();
        SyllabusTopic topic = topicRepository.findByIdAndSyllabusFacultyId(topicId, faculty.getId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Syllabus item not found."));
        Syllabus syllabus = topic.getSyllabus();
        validateTeachingAssignment(faculty, syllabus.getAcademicYear().getId(), syllabus.getGrade().getId(),
                syllabus.getSection().getId(), syllabus.getSubject().getId());
        if ("SECTION".equals(topic.getNodeType())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "History is available for topics, not section headings.");
        }
        int safePage = Math.max(0, page);
        int safeSize = Math.max(1, Math.min(size, 50));
        Pageable pageable = PageRequest.of(safePage, safeSize,
                Sort.by(Sort.Order.desc("occurredAt"), Sort.Order.desc("id")));
        Page<SyllabusActivityHistory> history = historyRepository
                .findByFacultyIdAndAcademicYearIdAndGradeIdAndSectionIdAndSubjectIdAndTopicIdentityKey(
                        faculty.getId(), syllabus.getAcademicYear().getId(), syllabus.getGrade().getId(),
                        syllabus.getSection().getId(), syllabus.getSubject().getId(),
                        topicIdentityKey(topic.getNodeType(), topic.getTitle()), pageable);
        return toHistoryPage(history);
    }

    private SyllabusHistoryPage toHistoryPage(Page<SyllabusActivityHistory> history) {
        List<SyllabusHistoryItem> items = history.getContent().stream().map(item ->
                new SyllabusHistoryItem(item.getId(), item.getActionType(), item.getFacultyName(),
                        item.getUnitTitle(), item.getTopicTitle(), item.getTopicNumbering(),
                        item.isPreviousCompleted(), item.isNewCompleted(), item.getPreviousRemarks(),
                        item.getNewRemarks(), item.getOccurredAt())).toList();
        return new SyllabusHistoryPage(items, history.getNumber(), history.getSize(),
                history.getTotalElements(), history.getTotalPages());
    }

    private String findUnitTitle(SyllabusTopic topic) {
        SyllabusTopic current = topic;
        while (current != null && !"SECTION".equals(current.getNodeType())) {
            current = current.getParent();
        }
        return current == null ? null : current.getTitle();
    }

    private String topicIdentityKey(String nodeType, String title) {
        String value = (nodeType == null ? "TOPIC" : nodeType.trim().toUpperCase(Locale.ROOT))
                + "|" + normalize(title == null ? "" : title);
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 is unavailable.", ex);
        }
    }

    private SyllabusResponse toResponse(Syllabus syllabus) {
        List<TopicResponse> nodes = topicRepository.findBySyllabusIdOrderByPositionAsc(syllabus.getId())
                .stream().map(this::toTopicResponse).toList();
        long total = nodes.stream().filter(node -> !"SECTION".equals(node.nodeType())).count();
        long completed = nodes.stream().filter(node -> !"SECTION".equals(node.nodeType()) && node.completed()).count();
        return new SyllabusResponse(syllabus.getId(), syllabus.getAcademicYear().getId(),
                syllabus.getAcademicYear().getName(), syllabus.getGrade().getId(), syllabus.getGrade().getName(),
                syllabus.getSection().getId(), syllabus.getSection().getName(), syllabus.getSubject().getId(),
                syllabus.getSubject().getName(), syllabus.getSubject().getCode(), syllabus.getSourceName(),
                syllabus.getSourceSize(), syllabus.getStartDate(), syllabus.getEndDate(),
                (int) total, (int) completed, nodes, readMilestones(syllabus));
    }

    private TopicResponse toTopicResponse(SyllabusTopic topic) {
        return new TopicResponse(topic.getId(), topic.getTitle(), topic.getPosition(),
                topic.isCompleted(), topic.getCompletedAt(), topic.getRemarks(), topic.getNodeType(), topic.getDisplayNumber(),
                topic.getParent() == null ? null : topic.getParent().getId());
    }

    private String normalizeNodeType(String supplied) {
        String type = supplied == null ? "TOPIC" : supplied.trim().toUpperCase(Locale.ROOT);
        if (!Set.of("SECTION", "TOPIC", "SUBTOPIC").contains(type)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unsupported syllabus item type.");
        }
        return type;
    }

    private String cleanNumber(String supplied) {
        if (supplied == null || supplied.isBlank()) return null;
        String value = supplied.trim();
        if (value.length() > 50) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Syllabus numbering is too long.");
        return value;
    }

    private void validateTeachingAssignment(User faculty, Long yearId, Long gradeId, Long sectionId, Long subjectId) {
        boolean assigned = facultyGradeAssignmentRepository
                .existsByFaculty_IdAndAcademicYear_IdAndGrade_IdAndSubject_IdAndSection_Id(
                        faculty.getId(), yearId, gradeId, subjectId, sectionId);
        if (!assigned) throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                "You do not have a Grade Assignment for this section, subject and academic year.");
    }

    private User currentFaculty() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication is required.");
        }
        User user = userRepository.findByUsername(authentication.getName())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Authenticated faculty account not found."));
        boolean faculty = user.getRoles() != null && user.getRoles().stream()
                .anyMatch(role -> role.getName() == RoleName.ROLE_FACULTY);
        if (!faculty) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only faculty members can manage syllabus trackers.");
        return user;
    }

    private String extractPdfText(MultipartFile file) {
        validatePdf(file);
        try (PDDocument document = Loader.loadPDF(file.getBytes())) {
            String text = new PDFTextStripper().getText(document);
            if (text == null || text.isBlank()) {
                throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                        "No selectable text was found. This PDF may be scanned; image OCR is not enabled in the current importer.");
            }
            return text;
        } catch (IOException ex) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "The syllabus PDF could not be read or is password-protected.");
        }
    }

    private List<ImportNode> extractStructure(String source) {
        List<ImportNode> nodes = new ArrayList<>();
        int currentSection = -1;
        int currentTopic = -1;
        int currentNode = -1;
        Pattern sectionPattern = Pattern.compile("(?i)^\\s*(unit|chapter|module|part|lesson|topic)\\s+([\\wIVXLCDM-]+)\\s*[:.)-]?\\s*(.*?)\\s*$");
        Pattern romanHeadingPattern = Pattern.compile("^\\s*([IVXLCDM]{1,8})([.)])\\s+(.+?)\\s*$");
        Pattern numericHeadingPattern = Pattern.compile("^\\s*([0-9]{1,3})([.)])\\s+(.+?)\\s*$");
        Pattern mainPattern = Pattern.compile("^\\s*(?:([0-9]{1,3}|[IVXLCDM]{1,8})([.)])|\\(([0-9]{1,3})\\))\\s+(.+?)\\s*$");
        Pattern subPattern = Pattern.compile("^\\s*(?:([0-9]{1,3}(?:\\.[0-9]{1,3})+|[a-zA-Z]|[ivxlcdmIVXLCDM]{1,8})([.)]?)|\\(([0-9]{1,3}(?:\\.[0-9]{1,3})+|[a-zA-Z]|[ivxlcdmIVXLCDM]{1,8})\\))\\s+(.+?)\\s*$");

        for (String raw : source.replace('\r', '\n').split("\\n")) {
            String line = raw.replaceAll("\\s+", " ").trim();
            if (line.isBlank() || line.length() > 1000 ||
                    line.matches("(?i)^page\\s+\\d+(?:\\s+of\\s+\\d+)?$")) continue;

            Matcher section = sectionPattern.matcher(line);
            if (section.matches()) {
                String title = section.group(3).trim();
                nodes.add(new ImportNode(title,
                        "SECTION", section.group(1).toUpperCase(Locale.ROOT) + " " + section.group(2), null));
                currentSection = nodes.size() - 1;
                currentTopic = -1;
                currentNode = nodes.size() - 1;
                continue;
            }

            Matcher romanHeading = romanHeadingPattern.matcher(line);
            Matcher numericHeading = numericHeadingPattern.matcher(line);
            boolean genericSection = false;
            String genericNumber = null;
            String genericTitle = null;
            if (romanHeading.matches()) {
                genericSection = true;
                genericNumber = romanHeading.group(1) + romanHeading.group(2);
                genericTitle = romanHeading.group(3).trim();
            } else if (numericHeading.matches()) {
                String candidate = numericHeading.group(3).trim();
                if (candidate.matches(".*[A-Za-z].*") && candidate.equals(candidate.toUpperCase(Locale.ROOT))) {
                    genericSection = true;
                    genericNumber = numericHeading.group(1) + numericHeading.group(2);
                    genericTitle = candidate;
                }
            }
            if (genericSection) {
                nodes.add(new ImportNode(genericTitle, "SECTION", genericNumber, null));
                currentSection = nodes.size() - 1;
                currentTopic = -1;
                currentNode = currentSection;
                continue;
            }

            Matcher main = mainPattern.matcher(line);
            if (main.matches()) {
                String number = main.group(1) != null ? main.group(1) + main.group(2) : "(" + main.group(3) + ")";
                String title = main.group(4).trim();
                if (main.group(3) != null && currentTopic >= 0) {
                    nodes.add(new ImportNode(title, "SUBTOPIC", number, currentTopic));
                    currentNode = nodes.size() - 1;
                } else {
                    nodes.add(new ImportNode(title, "TOPIC", number, currentSection >= 0 ? currentSection : null));
                    currentTopic = nodes.size() - 1;
                    currentNode = currentTopic;
                }
                continue;
            }

            Matcher sub = subPattern.matcher(line);
            if (sub.matches()) {
                String number = sub.group(1) != null ? sub.group(1) + (sub.group(2) == null ? "" : sub.group(2)) : "(" + sub.group(3) + ")";
                String title = sub.group(4).trim();
                if (currentTopic >= 0) {
                    nodes.add(new ImportNode(title, "SUBTOPIC", number, currentTopic));
                } else if (currentSection >= 0) {
                    nodes.add(new ImportNode(title, "TOPIC", number, currentSection));
                } else {
                    nodes.add(new ImportNode(title, "TOPIC", number, null));
                }
                currentNode = nodes.size() - 1;
                continue;
            }

            if (currentNode >= 0) {
                ImportNode previous = nodes.get(currentNode);
                nodes.set(currentNode, new ImportNode((previous.title() + " " + line).trim(),
                        previous.nodeType(), previous.numbering(), previous.parentIndex()));
            }
        }
        return nodes;
    }

    private void validatePdf(MultipartFile file) {
        if (file == null || file.isEmpty()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose a syllabus PDF.");
        if (file.getSize() > MAX_FILE_BYTES) throw new ResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE, "Syllabus files must be 25 MB or smaller.");
        try {
            byte[] header;
            try (var input = file.getInputStream()) {
                header = input.readNBytes(5);
            }
            if (!Arrays.equals(header, new byte[]{'%', 'P', 'D', 'F', '-'})) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The uploaded file is not a valid PDF.");
            }
        } catch (IOException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Could not read the uploaded syllabus.");
        }
    }

    private String safeName(String supplied) {
        if (supplied == null || supplied.isBlank()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The syllabus file must have a filename.");
        String normalized = supplied.replace('\\', '/');
        String name = normalized.substring(normalized.lastIndexOf('/') + 1).trim();
        if (name.isBlank() || name.contains("..") || name.length() > 255) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid syllabus filename.");
        }
        return name;
    }

    private String normalize(String value) {
        return value.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", " ").trim();
    }

    private void deleteQuietly(Path path) {
        try {
            if (path.normalize().startsWith(storageRoot)) Files.deleteIfExists(path);
        } catch (IOException ignored) {
            // Keep the original operation result if cleanup fails.
        }
    }

    private record CompletionRecord(Instant completedAt, String remarks) {}
    public record ImportNode(String title, String nodeType, String numbering, Integer parentIndex) {}
    public record ImportPreview(String sourceFilename, int detectedTopicCount, List<ImportNode> nodes, List<String> warnings) {}
    public record SyllabusHistoryItem(Long id, String actionType, String facultyName,
            String unitTitle, String topicTitle, String topicNumbering, boolean previousCompleted, boolean newCompleted,
            String previousRemarks, String newRemarks, Instant occurredAt) {}
    public record SyllabusHistoryPage(List<SyllabusHistoryItem> items, int page, int size,
            long totalElements, int totalPages) {}
    public record TopicResponse(Long id, String title, int position, boolean completed, Instant completedAt,
                                String remarks, String nodeType, String numbering, Long parentId) {}
    public record MilestoneRequest(String key, String title, LocalDate targetDate) {}
    public record MilestoneResponse(String key, String title, String numbering, LocalDate targetDate) {}
    public record SyllabusResponse(Long id, Long academicYearId, String academicYearName, Long gradeId,
            String gradeName, Long sectionId, String sectionName, Long subjectId, String subjectName,
            String subjectCode, String sourceName, long sourceSize, LocalDate startDate, LocalDate endDate,
            int totalTopics, int completedTopics, List<TopicResponse> topics,
            List<MilestoneResponse> milestones) {}
}
