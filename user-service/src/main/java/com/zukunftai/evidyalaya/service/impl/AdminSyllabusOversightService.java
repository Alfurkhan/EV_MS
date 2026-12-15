package com.zukunftai.evidyalaya.service.impl;

import com.zukunftai.evidyalaya.database.*;
import com.zukunftai.evidyalaya.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;

import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class AdminSyllabusOversightService {
    private final AcademicYearRepository academicYearRepository;
    private final GradeRepository gradeRepository;
    private final SectionRepository sectionRepository;
    private final FacultyGradeAssignmentRepository assignmentRepository;
    private final SyllabusRepository syllabusRepository;
    private final SyllabusTopicRepository topicRepository;
    private final SyllabusActivityHistoryRepository historyRepository;

    public OverviewResponse getOverview(Long academicYearId, Long gradeId, Long sectionId) {
        List<AcademicYear> years = academicYearRepository.findAll(Sort.by(Sort.Direction.DESC, "startDate"));
        if (academicYearId != null && years.stream().noneMatch(y -> y.getId().equals(academicYearId))) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Academic year not found.");
        }
        List<FacultyGradeAssignment> assignments = assignmentRepository.findAllByOrderByAcademicYearNameAscGradeNameAscSubjectNameAscSectionNameAsc();
        List<Syllabus> syllabuses = syllabusRepository.findAllByOrderByIdAsc();

        Map<GroupKey, Aggregate> groups = new LinkedHashMap<>();
        for (FacultyGradeAssignment a : assignments) {
            if (academicYearId != null && !a.getAcademicYear().getId().equals(academicYearId)) continue;
            if (gradeId != null && !a.getGrade().getId().equals(gradeId)) continue;
            if (sectionId != null && !a.getSection().getId().equals(sectionId)) continue;
            GroupKey key = new GroupKey(a.getAcademicYear().getId(), a.getGrade().getId(),
                    a.getSection().getId(), a.getSubject().getId());
            Aggregate aggregate = groups.computeIfAbsent(key, ignored -> new Aggregate(
                    a.getAcademicYear().getName(), a.getGrade().getName(), a.getSection().getName(),
                    a.getSubject().getName(), a.getSubject().getCode()));
            aggregate.faculty.put(a.getFaculty().getId(), a.getFaculty().getFullName() == null
                    ? a.getFaculty().getUsername() : a.getFaculty().getFullName());
        }

        for (Syllabus syllabus : syllabuses) {
            if (academicYearId != null && !syllabus.getAcademicYear().getId().equals(academicYearId)) continue;
            if (gradeId != null && !syllabus.getGrade().getId().equals(gradeId)) continue;
            if (sectionId != null && !syllabus.getSection().getId().equals(sectionId)) continue;
            GroupKey key = new GroupKey(syllabus.getAcademicYear().getId(), syllabus.getGrade().getId(),
                    syllabus.getSection().getId(), syllabus.getSubject().getId());
            Aggregate aggregate = groups.computeIfAbsent(key, ignored -> new Aggregate(
                    syllabus.getAcademicYear().getName(), syllabus.getGrade().getName(),
                    syllabus.getSection().getName(), syllabus.getSubject().getName(),
                    syllabus.getSubject().getCode()));
            aggregate.uploadedSyllabuses++;
            List<SyllabusTopic> topics = topicRepository.findBySyllabusIdOrderByPositionAsc(syllabus.getId());
            for (SyllabusTopic topic : topics) {
                if ("SECTION".equalsIgnoreCase(topic.getNodeType())) continue;
                aggregate.totalItems++;
                if (topic.isCompleted()) aggregate.completedItems++;
            }
            if (syllabus.getFaculty() != null) {
                aggregate.faculty.putIfAbsent(syllabus.getFaculty().getId(),
                        syllabus.getFaculty().getFullName() == null
                                ? syllabus.getFaculty().getUsername() : syllabus.getFaculty().getFullName());
            }
        }

        List<SubjectProgress> subjects = groups.entrySet().stream()
                .sorted(Comparator.comparing(e -> e.getValue().subjectName, String.CASE_INSENSITIVE_ORDER))
                .map(e -> e.getValue().toResponse(e.getKey()))
                .toList();
        long total = subjects.stream().mapToLong(SubjectProgress::totalItems).sum();
        long completed = subjects.stream().mapToLong(SubjectProgress::completedItems).sum();
        long assigned = subjects.stream().mapToLong(SubjectProgress::assignedFacultyCount).sum();
        long uploaded = subjects.stream().mapToLong(SubjectProgress::uploadedSyllabusCount).sum();
        int percentage = total == 0 ? 0 : (int) Math.round(completed * 100.0 / total);

        List<YearOption> yearOptions = years.stream()
                .map(y -> new YearOption(y.getId(), y.getName(), y.isActive())).toList();
        Map<Long, String> facultyMap = new LinkedHashMap<>();
        assignments.forEach(a -> facultyMap.putIfAbsent(a.getFaculty().getId(),
                a.getFaculty().getFullName() == null ? a.getFaculty().getUsername() : a.getFaculty().getFullName()));
        List<FacultyOption> facultyOptions = facultyMap.entrySet().stream()
                .map(e -> new FacultyOption(e.getKey(), e.getValue()))
                .sorted(Comparator.comparing(FacultyOption::name, String.CASE_INSENSITIVE_ORDER)).toList();
        List<GradeOption> gradeOptions = new ArrayList<>();
        for (AcademicYear year : years) {
            if (academicYearId != null && !year.getId().equals(academicYearId)) continue;
            for (Grade grade : gradeRepository.findByAcademicYearAndActiveTrue(year)) {
                if (gradeId != null && !grade.getId().equals(gradeId)) continue;
                gradeOptions.add(new GradeOption(grade.getId(), grade.getName(), year.getId()));
            }
        }
        List<SectionOption> sectionOptions = new ArrayList<>();
        for (Grade grade : gradeRepository.findAll()) {
            if (gradeId != null && !grade.getId().equals(gradeId)) continue;
            if (academicYearId != null && !grade.getAcademicYear().getId().equals(academicYearId)) continue;
            for (Section section : sectionRepository.findByGradeAndActiveTrue(grade)) {
                if (sectionId != null && !section.getId().equals(sectionId)) continue;
                sectionOptions.add(new SectionOption(section.getId(), section.getName(), grade.getId()));
            }
        }
        return new OverviewResponse(yearOptions, gradeOptions, sectionOptions, facultyOptions, subjects,
                percentage, completed, total, assigned, uploaded);
    }

    public SubjectDetailsResponse getSubjectDetails(Long academicYearId, Long gradeId,
                                                     Long sectionId, Long subjectId) {
        List<Syllabus> records = syllabusRepository.findAllByOrderByIdAsc().stream()
                .filter(s -> s.getAcademicYear().getId().equals(academicYearId)
                        && s.getGrade().getId().equals(gradeId)
                        && s.getSection().getId().equals(sectionId)
                        && s.getSubject().getId().equals(subjectId))
                .toList();
        List<FacultyGradeAssignment> assignments = assignmentRepository.findAllByOrderByAcademicYearNameAscGradeNameAscSubjectNameAscSectionNameAsc()
                .stream().filter(a -> a.getAcademicYear().getId().equals(academicYearId)
                        && a.getGrade().getId().equals(gradeId)
                        && a.getSection().getId().equals(sectionId)
                        && a.getSubject().getId().equals(subjectId)).toList();
        if (records.isEmpty() && assignments.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Subject assignment not found for this class.");
        }
        Map<String, UnitAggregate> units = new LinkedHashMap<>();
        long total = 0, completed = 0;
        Set<String> faculty = assignments.stream().map(a -> a.getFaculty().getFullName() == null
                ? a.getFaculty().getUsername() : a.getFaculty().getFullName())
                .collect(Collectors.toCollection(LinkedHashSet::new));
        for (Syllabus syllabus : records) {
            faculty.add(syllabus.getFaculty().getFullName() == null
                    ? syllabus.getFaculty().getUsername() : syllabus.getFaculty().getFullName());
            List<SyllabusTopic> topics = topicRepository.findBySyllabusIdOrderByPositionAsc(syllabus.getId());
            for (SyllabusTopic topic : topics) {
                if ("SECTION".equalsIgnoreCase(topic.getNodeType())) continue;
                total++;
                if (topic.isCompleted()) completed++;
                SyllabusTopic root = topic;
                while (root.getParent() != null && !"SECTION".equalsIgnoreCase(root.getParent().getNodeType())) {
                    root = root.getParent();
                }
                String unit = root.getParent() == null ? "Uncategorized" : root.getParent().getTitle();
                String unitKey = syllabus.getFaculty().getId() + ":" + unit;
                UnitAggregate aggregate = units.computeIfAbsent(unitKey,
                        ignored -> new UnitAggregate(unit, facultyName(syllabus)));
                aggregate.total++;
                if (topic.isCompleted()) aggregate.completed++;
            }
        }
        String academicYearName = !records.isEmpty() ? records.get(0).getAcademicYear().getName() : assignments.get(0).getAcademicYear().getName();
        String gradeName = !records.isEmpty() ? records.get(0).getGrade().getName() : assignments.get(0).getGrade().getName();
        String sectionName = !records.isEmpty() ? records.get(0).getSection().getName() : assignments.get(0).getSection().getName();
        String subjectName = !records.isEmpty() ? records.get(0).getSubject().getName() : assignments.get(0).getSubject().getName();
        for (Syllabus syllabus : records) faculty.add(facultyName(syllabus));
        int percent = total == 0 ? 0 : (int) Math.round(completed * 100.0 / total);
        return new SubjectDetailsResponse(academicYearId, academicYearName,
                gradeId, gradeName, sectionId, sectionName, subjectId, subjectName,
                percent, completed, total, records.size(), faculty.size(), List.copyOf(faculty),
                units.values().stream().map(UnitAggregate::toResponse).toList());
    }

    public HistoryPage getHistory(Long academicYearId, Long gradeId, Long sectionId,
                                  Long subjectId, Long facultyId, String actionType,
                                  int page, int size, String sortDirection) {
        String action = actionType == null || actionType.isBlank() ? null : actionType.trim().toUpperCase(Locale.ROOT);
        if (action != null && !Set.of("COMPLETED", "REOPENED", "REMARKS_UPDATED").contains(action)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unsupported history action type.");
        }
        int safePage = Math.max(0, page);
        int safeSize = Math.max(1, Math.min(size, 100));
        Sort.Direction direction = "DESC".equalsIgnoreCase(sortDirection) ? Sort.Direction.DESC : Sort.Direction.ASC;
        Page<SyllabusActivityHistory> result = historyRepository.findAdminHistory(
                academicYearId, gradeId, sectionId, subjectId, facultyId, action,
                PageRequest.of(safePage, safeSize, Sort.by(direction, "occurredAt")));
        List<HistoryItem> items = result.getContent().stream().map(h -> new HistoryItem(
                h.getId(), h.getFacultyId(), h.getFacultyName(), h.getAcademicYearId(), h.getAcademicYearName(),
                h.getGradeId(), h.getGradeName(), h.getSectionId(), h.getSectionName(),
                h.getSubjectId(), h.getSubjectName(), h.getActionType(), h.getUnitTitle(),
                h.getTopicTitle(), h.getTopicNumbering(), h.isPreviousCompleted(), h.isNewCompleted(),
                h.getPreviousRemarks(), h.getNewRemarks(), h.getOccurredAt())).toList();
        return new HistoryPage(items, result.getNumber(), result.getSize(),
                result.getTotalElements(), result.getTotalPages());
    }

    private String facultyName(Syllabus syllabus) {
        return syllabus.getFaculty().getFullName() == null
                ? syllabus.getFaculty().getUsername() : syllabus.getFaculty().getFullName();
    }

    private record GroupKey(Long academicYearId, Long gradeId, Long sectionId, Long subjectId) {}
    private static class Aggregate {
        String academicYearName, gradeName, sectionName, subjectName, subjectCode;
        Map<Long, String> faculty = new LinkedHashMap<>();
        long uploadedSyllabuses, totalItems, completedItems;
        Aggregate(String year, String grade, String section, String subject, String code) {
            academicYearName=year; gradeName=grade; sectionName=section; subjectName=subject; subjectCode=code;
        }
        SubjectProgress toResponse(GroupKey k) {
            int pct = totalItems == 0 ? 0 : (int)Math.round(completedItems*100.0/totalItems);
            return new SubjectProgress(k.academicYearId,k.gradeId,k.sectionId,k.subjectId,
                    academicYearName,gradeName,sectionName,subjectName,subjectCode,
                    faculty.size(),(int)uploadedSyllabuses,completedItems,totalItems,pct,List.copyOf(faculty.values()));
        }
    }
    private static class UnitAggregate {
        String title, facultyName; long total, completed;
        UnitAggregate(String title, String facultyName) { this.title=title; this.facultyName=facultyName; }
        UnitProgress toResponse() {
            return new UnitProgress(title, facultyName, completed, total,
                    total==0?0:(int)Math.round(completed*100.0/total));
        }
    }
    public record YearOption(Long id, String name, boolean active) {}
    public record GradeOption(Long id, String name, Long academicYearId) {}
    public record SectionOption(Long id, String name, Long gradeId) {}
    public record FacultyOption(Long id, String name) {}
    public record SubjectProgress(Long academicYearId, Long gradeId, Long sectionId, Long subjectId,
            String academicYearName, String gradeName, String sectionName, String subjectName, String subjectCode,
            int assignedFacultyCount, int uploadedSyllabusCount, long completedItems, long totalItems,
            int completionPercentage, List<String> facultyNames) {}
    public record OverviewResponse(List<YearOption> academicYears, List<GradeOption> grades,
            List<SectionOption> sections, List<FacultyOption> faculties, List<SubjectProgress> subjects, int completionPercentage,
            long completedItems, long totalItems, long assignedFacultyCount, long uploadedSyllabusCount) {}
    public record UnitProgress(String unitTitle, String facultyName, long completedItems,
            long totalItems, int completionPercentage) {}
    public record SubjectDetailsResponse(Long academicYearId, String academicYearName, Long gradeId,
            String gradeName, Long sectionId, String sectionName, Long subjectId, String subjectName,
            int completionPercentage, long completedItems, long totalItems, int uploadedSyllabusCount,
            int assignedFacultyCount, List<String> facultyNames, List<UnitProgress> units) {}
    public record HistoryItem(Long id, Long facultyId, String facultyName, Long academicYearId,
            String academicYearName, Long gradeId, String gradeName, Long sectionId, String sectionName,
            Long subjectId, String subjectName, String actionType, String unitTitle, String topicTitle,
            String topicNumbering, boolean previousCompleted, boolean newCompleted,
            String previousRemarks, String newRemarks, java.time.Instant occurredAt) {}
    public record HistoryPage(List<HistoryItem> items, int page, int size, long totalElements, int totalPages) {}
}