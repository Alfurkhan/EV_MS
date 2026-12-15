package com.zukunftai.evidyalaya.controller;

import com.zukunftai.evidyalaya.service.impl.AdminSyllabusOversightService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping(path = "/syllabus/admin", produces = "application/json")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class AdminSyllabusOversightController {
    private final AdminSyllabusOversightService service;

    @GetMapping("/overview")
    public AdminSyllabusOversightService.OverviewResponse overview(
            @RequestParam(required = false) Long academicYearId,
            @RequestParam(required = false) Long gradeId,
            @RequestParam(required = false) Long sectionId) {
        return service.getOverview(academicYearId, gradeId, sectionId);
    }

    @GetMapping("/subjects/{subjectId}/details")
    public AdminSyllabusOversightService.SubjectDetailsResponse subjectDetails(
            @PathVariable Long subjectId,
            @RequestParam Long academicYearId,
            @RequestParam Long gradeId,
            @RequestParam Long sectionId) {
        return service.getSubjectDetails(academicYearId, gradeId, sectionId, subjectId);
    }

    @GetMapping("/history")
    public AdminSyllabusOversightService.HistoryPage history(
            @RequestParam(required = false) Long academicYearId,
            @RequestParam(required = false) Long gradeId,
            @RequestParam(required = false) Long sectionId,
            @RequestParam(required = false) Long subjectId,
            @RequestParam(required = false) Long facultyId,
            @RequestParam(required = false) String actionType,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(defaultValue = "DESC") String sortDirection) {
        return service.getHistory(academicYearId, gradeId, sectionId, subjectId,
                facultyId, actionType, page, size, sortDirection);
    }
}
