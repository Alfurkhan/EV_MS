package com.zukunftai.evidyalaya.controller;

import com.zukunftai.evidyalaya.service.impl.SyllabusTrackerService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.time.LocalDate;

@RestController
@RequestMapping(path = "/syllabus/faculty", produces = MediaType.APPLICATION_JSON_VALUE)
@RequiredArgsConstructor
@PreAuthorize("hasRole('FACULTY')")
public class SyllabusTrackerController {
    private final SyllabusTrackerService syllabusService;

    @GetMapping(path = "/student/subjects/{subjectId}")
    @PreAuthorize("hasRole('STUDENT')")
    public SyllabusTrackerService.SyllabusResponse getForStudent(@PathVariable Long subjectId) {
        return syllabusService.getForStudent(subjectId);
    }

    @PostMapping(path = "/preview", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public SyllabusTrackerService.ImportPreview preview(@RequestParam("file") MultipartFile file) {
        return syllabusService.preview(file);
    }

    @GetMapping("/assignment")
    public SyllabusTrackerService.SyllabusResponse getForAssignment(
            @RequestParam Long academicYearId,
            @RequestParam Long gradeId,
            @RequestParam Long sectionId,
            @RequestParam Long subjectId) {
        return syllabusService.getForAssignment(academicYearId, gradeId, sectionId, subjectId);
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public SyllabusTrackerService.SyllabusResponse saveOrReplace(
            @RequestParam Long academicYearId,
            @RequestParam Long gradeId,
            @RequestParam Long sectionId,
            @RequestParam Long subjectId,
            @RequestParam("file") MultipartFile file,
            @RequestParam String topics,
            @RequestParam(defaultValue = "false") boolean resetProgress) {
        return syllabusService.saveOrReplace(
                academicYearId, gradeId, sectionId, subjectId, file, topics, resetProgress);
    }

    @PutMapping("/schedule")
    public SyllabusTrackerService.SyllabusResponse updateSchedule(
            @RequestParam Long academicYearId,
            @RequestParam Long gradeId,
            @RequestParam Long sectionId,
            @RequestParam Long subjectId,
            @RequestBody ScheduleRequest request) {
        return syllabusService.updateSchedule(academicYearId, gradeId, sectionId, subjectId,
                request.startDate(), request.endDate());
    }

    @PutMapping("/milestones")
    public java.util.List<SyllabusTrackerService.MilestoneResponse> updateMilestones(
            @RequestParam Long academicYearId,
            @RequestParam Long gradeId,
            @RequestParam Long sectionId,
            @RequestParam Long subjectId,
            @RequestBody MilestonesRequest request) {
        return syllabusService.updateMilestones(academicYearId, gradeId, sectionId, subjectId,
                request.milestones());
    }

    @DeleteMapping("/assignment")
    public void removeForAssignment(
            @RequestParam Long academicYearId,
            @RequestParam Long gradeId,
            @RequestParam Long sectionId,
            @RequestParam Long subjectId) {
        syllabusService.removeForAssignment(academicYearId, gradeId, sectionId, subjectId);
    }

    @PutMapping("/topics/{topicId}/completion")
    public SyllabusTrackerService.TopicResponse setCompletion(
            @PathVariable Long topicId,
            @RequestBody CompletionRequest request) {
        return syllabusService.setTopicCompletion(topicId, request.completed(), request.remarks());
    }

    @GetMapping("/history")
    public SyllabusTrackerService.SyllabusHistoryPage getAssignmentHistory(
            @RequestParam Long academicYearId,
            @RequestParam Long gradeId,
            @RequestParam Long sectionId,
            @RequestParam Long subjectId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(defaultValue = "ASC") String sortDirection) {
        return syllabusService.getAssignmentHistory(academicYearId, gradeId, sectionId, subjectId,
                page, size, sortDirection);
    }

    @GetMapping("/topics/{topicId}/history")
    public SyllabusTrackerService.SyllabusHistoryPage getTopicHistory(
            @PathVariable Long topicId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return syllabusService.getTopicHistory(topicId, page, size);
    }

    public record CompletionRequest(boolean completed, String remarks) {}
    public record ScheduleRequest(LocalDate startDate, LocalDate endDate) {}
    public record MilestonesRequest(java.util.List<SyllabusTrackerService.MilestoneRequest> milestones) {}
}
