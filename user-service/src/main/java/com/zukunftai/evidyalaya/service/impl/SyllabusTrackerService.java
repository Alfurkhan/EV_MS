package com.zukunftai.evidyalaya.service.impl;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.zukunftai.evidyalaya.database.*;
import com.zukunftai.evidyalaya.repository.*;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;
import org.springframework.beans.factory.annotation.Value;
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
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
public class SyllabusTrackerService {
    private static final long MAX_FILE_BYTES = 25L * 1024 * 1024;
    private static final Pattern NUMBERED_TOPIC = Pattern.compile("(?i)(?:^|\\s)(?:topic\\s*)?(\\d{1,3}(?:\\.\\d{1,3})*)\\s*[.)\\-:]\\s*");
    private static final Pattern UNIT_TOPIC = Pattern.compile("^\\s*(unit|chapter|module)\\s+([\\wIVX-]+)\\s*[:.\\-]?\\s*(.{2,})?$", Pattern.CASE_INSENSITIVE);

    private final SyllabusRepository syllabusRepository;
    private final SyllabusTopicRepository topicRepository;
    private final AcademicYearRepository academicYearRepository;
    private final GradeRepository gradeRepository;
    private final SectionRepository sectionRepository;
    private final SubjectRepository subjectRepository;
    private final UserRepository userRepository;
    private final TimetableRepository timetableRepository;
    private final ObjectMapper objectMapper;
    private final Path storageRoot;

    public SyllabusTrackerService(
            SyllabusRepository syllabusRepository,
            SyllabusTopicRepository topicRepository,
            AcademicYearRepository academicYearRepository,
            GradeRepository gradeRepository,
            SectionRepository sectionRepository,
            SubjectRepository subjectRepository,
            UserRepository userRepository,
            TimetableRepository timetableRepository,
            ObjectMapper objectMapper,
            @Value("${app.syllabus-storage-dir:uploads/syllabuses}") String storageDirectory) {
        this.syllabusRepository = syllabusRepository;
        this.topicRepository = topicRepository;
        this.academicYearRepository = academicYearRepository;
        this.gradeRepository = gradeRepository;
        this.sectionRepository = sectionRepository;
        this.subjectRepository = subjectRepository;
        this.userRepository = userRepository;
        this.timetableRepository = timetableRepository;
        this.objectMapper = objectMapper;
        this.storageRoot = Paths.get(storageDirectory).toAbsolutePath().normalize();
    }

    public ImportPreview preview(MultipartFile file) {
        String text = extractPdfText(file);
        List<String> topics = extractTopics(text);
        List<String> warnings = new ArrayList<>();
        if (topics.isEmpty()) {
            warnings.add("No clear numbered topics, units or chapters were detected. You can add topics manually before saving.");
        }
        warnings.add("Review the extracted topic names and order before saving the syllabus.");
        return new ImportPreview(file.getOriginalFilename(), topics.size(), topics, warnings);
    }

    @Transactional(readOnly = true)
    public SyllabusResponse getForAssignment(Long academicYearId, Long gradeId, Long sectionId, Long subjectId) {
        User faculty = currentFaculty();
        Syllabus syllabus = syllabusRepository
                .findByAcademicYearIdAndGradeIdAndSectionIdAndSubjectIdAndFacultyId(
                        academicYearId, gradeId, sectionId, subjectId, faculty.getId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "No syllabus has been uploaded for this teaching assignment yet."));
        return toResponse(syllabus);
    }

    @Transactional
    public SyllabusResponse saveOrReplace(
            Long academicYearId, Long gradeId, Long sectionId, Long subjectId,
            MultipartFile file, String topicsJson, boolean resetProgress) {
        User faculty = currentFaculty();
        validateTeachingAssignment(faculty, academicYearId, gradeId, sectionId, subjectId);
        validatePdf(file);

        List<String> topicTitles;
        try {
            topicTitles = objectMapper.readValue(topicsJson, new TypeReference<List<String>>() {});
        } catch (Exception ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The reviewed topic list is invalid.");
        }
        topicTitles = topicTitles.stream().filter(Objects::nonNull).map(String::trim)
                .filter(value -> !value.isBlank()).distinct().toList();
        if (topicTitles.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Add at least one syllabus topic before saving.");
        }
        if (topicTitles.size() > 500) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A syllabus can contain at most 500 topics.");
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
        if (!destination.startsWith(storageRoot)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid syllabus file path.");
        }
        String oldPath = null;
        try {
            Files.createDirectories(storageRoot);
            try (var input = file.getInputStream()) {
                Files.copy(input, destination);
            }
        } catch (IOException ex) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Could not store the syllabus file.", ex);
        }

        try {
            Optional<Syllabus> existing = syllabusRepository
                    .findByAcademicYearIdAndGradeIdAndSectionIdAndSubjectIdAndFacultyId(
                            academicYearId, gradeId, sectionId, subjectId, faculty.getId());
            Syllabus syllabus;
            Map<String, Boolean> previousCompletion = new HashMap<>();
            Instant now = Instant.now();

            if (existing.isPresent()) {
                syllabus = existing.get();
                oldPath = syllabus.getSourcePath();
                if (!resetProgress) {
                    topicRepository.findBySyllabusIdOrderByPositionAsc(syllabus.getId())
                            .forEach(topic -> previousCompletion.put(normalize(topic.getTitle()), topic.isCompleted()));
                }
                topicRepository.deleteBySyllabusId(syllabus.getId());
            } else {
                syllabus = Syllabus.builder()
                        .academicYear(year).grade(grade).section(section).subject(subject).faculty(faculty)
                        .createdAt(now).build();
            }

            syllabus.setSourcePath(storedName);
            syllabus.setSourceName(originalName);
            syllabus.setSourceContentType("application/pdf");
            syllabus.setSourceSize(file.getSize());
            syllabus.setUpdatedAt(now);
            Syllabus saved = syllabusRepository.save(syllabus);

            List<SyllabusTopic> topics = new ArrayList<>();
            for (int i = 0; i < topicTitles.size(); i++) {
                String title = topicTitles.get(i);
                boolean completed = !resetProgress && previousCompletion.getOrDefault(normalize(title), false);
                topics.add(SyllabusTopic.builder()
                        .syllabus(saved).title(title).position(i + 1).nodeType("TOPIC").displayNumber(String.valueOf(i + 1)).parent(null).completed(completed)
                        .completedAt(completed ? now : null).createdAt(now).updatedAt(now).build());
            }
            topicRepository.saveAll(topics);
            if (oldPath != null && !oldPath.equals(storedName)) {
                Path oldFile = storageRoot.resolve(oldPath).normalize();
                if (oldFile.startsWith(storageRoot)) {
                    TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                        @Override
                        public void afterCommit() {
                            deleteQuietly(oldFile);
                        }
                    });
                }
            }
            return toResponse(saved);
        } catch (RuntimeException ex) {
            deleteQuietly(destination);
            throw ex;
        }
    }

    @Transactional
    public void removeForAssignment(Long academicYearId, Long gradeId, Long sectionId, Long subjectId) {
        User faculty = currentFaculty();
        validateTeachingAssignment(faculty, academicYearId, gradeId, sectionId, subjectId);
        Syllabus syllabus = syllabusRepository
                .findByAcademicYearIdAndGradeIdAndSectionIdAndSubjectIdAndFacultyId(
                        academicYearId, gradeId, sectionId, subjectId, faculty.getId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "No syllabus exists for this teaching assignment."));
        Path storedFile = storageRoot.resolve(syllabus.getSourcePath()).normalize();
        syllabusRepository.delete(syllabus);
        if (storedFile.startsWith(storageRoot)) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() { deleteQuietly(storedFile); }
            });
        }
    }

    @Transactional
    public TopicResponse setTopicCompletion(Long topicId, boolean completed) {
        User faculty = currentFaculty();
        SyllabusTopic topic = topicRepository.findByIdAndSyllabusFacultyId(topicId, faculty.getId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Syllabus topic not found."));
        Instant now = Instant.now();
        topic.setCompleted(completed);
        topic.setCompletedAt(completed ? now : null);
        topic.setUpdatedAt(now);
        SyllabusTopic saved = topicRepository.save(topic);
        return toTopicResponse(saved);
    }

    private SyllabusResponse toResponse(Syllabus syllabus) {
        List<TopicResponse> topics = topicRepository.findBySyllabusIdOrderByPositionAsc(syllabus.getId())
                .stream().map(this::toTopicResponse).toList();
        long completed = topics.stream().filter(TopicResponse::completed).count();
        return new SyllabusResponse(syllabus.getId(), syllabus.getAcademicYear().getId(),
                syllabus.getAcademicYear().getName(), syllabus.getGrade().getId(), syllabus.getGrade().getName(),
                syllabus.getSection().getId(), syllabus.getSection().getName(), syllabus.getSubject().getId(),
                syllabus.getSubject().getName(), syllabus.getSubject().getCode(), syllabus.getSourceName(),
                syllabus.getSourceSize(), topics.size(), (int) completed, topics);
    }

    private TopicResponse toTopicResponse(SyllabusTopic topic) {
        return new TopicResponse(topic.getId(), topic.getTitle(), topic.getPosition(),
                topic.isCompleted(), topic.getCompletedAt());
    }

    private void validateTeachingAssignment(User faculty, Long yearId, Long gradeId, Long sectionId, Long subjectId) {
        boolean assigned = timetableRepository.findByFacultyAndStatusAndActiveTrue(faculty, TimetableStatus.APPROVED)
                .stream().anyMatch(item -> item.getAcademicYear().getId().equals(yearId)
                        && item.getGrade().getId().equals(gradeId)
                        && item.getSection().getId().equals(sectionId)
                        && item.getSubject().getId().equals(subjectId));
        if (!assigned) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You do not have an approved teaching assignment for this class and subject.");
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

    private List<String> extractTopics(String source) {
        LinkedHashSet<String> numberedTopics = new LinkedHashSet<>();
        LinkedHashSet<String> unitHeadings = new LinkedHashSet<>();
        String currentTopic = null;

        for (String raw : source.replace('\r', '\n').split("\\n")) {
            String line = raw.replaceAll("\\s+", " ").trim();
            if (line.isBlank() || line.length() > 1000) continue;

            Matcher unit = UNIT_TOPIC.matcher(line);
            if (unit.matches()) {
                if (currentTopic != null && currentTopic.length() >= 4) {
                    numberedTopics.add(currentTopic);
                    currentTopic = null;
                }
                String heading = unit.group(1) + " " + unit.group(2)
                        + (unit.group(3) == null ? "" : " - " + unit.group(3).trim());
                unitHeadings.add(heading);
                continue;
            }

            Matcher numbered = NUMBERED_TOPIC.matcher(line);
            List<Integer> starts = new ArrayList<>();
            List<Integer> ends = new ArrayList<>();
            while (numbered.find()) {
                starts.add(numbered.start());
                ends.add(numbered.end());
            }

            if (!starts.isEmpty()) {
                if (currentTopic != null && currentTopic.length() >= 4) {
                    numberedTopics.add(currentTopic);
                }
                currentTopic = null;

                for (int i = 0; i < starts.size(); i++) {
                    int titleStart = ends.get(i);
                    int titleEnd = i + 1 < starts.size() ? starts.get(i + 1) : line.length();
                    String title = line.substring(titleStart, titleEnd)
                            .replaceAll("^[:.)\\-\\s]+", "")
                            .replaceAll("[\\s|•]+$", "")
                            .trim();
                    if (title.length() < 4) continue;

                    if (currentTopic != null && currentTopic.length() >= 4) {
                        numberedTopics.add(currentTopic);
                    }
                    currentTopic = title;
                }
            } else if (currentTopic != null) {
                currentTopic = (currentTopic + " " + line).replaceAll("\\s+", " ").trim();
            }
        }

        if (currentTopic != null && currentTopic.length() >= 4) {
            numberedTopics.add(currentTopic);
        }

        // Prefer explicitly numbered topics; use unit/chapter headings only as a fallback.
        return new ArrayList<>(numberedTopics.isEmpty() ? unitHeadings : numberedTopics);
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

    public record ImportPreview(String sourceFilename, int detectedTopicCount, List<String> topics, List<String> warnings) {}
    public record TopicResponse(Long id, String title, int position, boolean completed, Instant completedAt) {}
    public record SyllabusResponse(Long id, Long academicYearId, String academicYearName, Long gradeId,
            String gradeName, Long sectionId, String sectionName, Long subjectId, String subjectName,
            String subjectCode, String sourceName, long sourceSize, int totalTopics, int completedTopics,
            List<TopicResponse> topics) {}
}
