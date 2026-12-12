package com.zukunftai.evidyalaya.controller;

import com.zukunftai.evidyalaya.model.FacultyGradeAssignmentBatchRequest;
import com.zukunftai.evidyalaya.model.FacultyGradeAssignmentGroupUpdateRequest;
import com.zukunftai.evidyalaya.model.FacultyGradeAssignmentRequest;
import com.zukunftai.evidyalaya.model.FacultyGradeAssignmentResponse;
import com.zukunftai.evidyalaya.service.FacultyGradeAssignmentService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping(path = "/faculty-grade-assignments", produces = "application/json")
@RequiredArgsConstructor
public class FacultyGradeAssignmentController {
    private final FacultyGradeAssignmentService service;

    @GetMapping
    @PreAuthorize("hasRole('ADMIN')")
    public List<FacultyGradeAssignmentResponse> getAll() { return service.getAll(); }

    @PostMapping(consumes = "application/json")
    @PreAuthorize("hasRole('ADMIN')")
    @ResponseStatus(HttpStatus.CREATED)
    public List<FacultyGradeAssignmentResponse> create(@Valid @RequestBody FacultyGradeAssignmentRequest request) {
        return service.create(request);
    }

    @PostMapping(path = "/batch", consumes = "application/json")
    @PreAuthorize("hasRole('ADMIN')")
    @ResponseStatus(HttpStatus.CREATED)
    public List<FacultyGradeAssignmentResponse> createBatch(@Valid @RequestBody FacultyGradeAssignmentBatchRequest request) {
        return service.createBatch(request);
    }

    @PutMapping(path = "/group", consumes = "application/json")
    @PreAuthorize("hasRole('ADMIN')")
    public List<FacultyGradeAssignmentResponse> updateGroup(@Valid @RequestBody FacultyGradeAssignmentGroupUpdateRequest request) {
        return service.updateGroup(request);
    }

    @DeleteMapping("/group")
    @PreAuthorize("hasRole('ADMIN')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteGroup(@RequestParam Long academicYearId, @RequestParam Long facultyId,
            @RequestParam Long gradeId, @RequestParam Long subjectId) {
        service.deleteGroup(academicYearId, facultyId, gradeId, subjectId);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) { service.delete(id); }

    @GetMapping("/my")
    @PreAuthorize("hasRole('FACULTY')")
    public List<FacultyGradeAssignmentResponse> getMyAssignments() { return service.getForCurrentFaculty(); }
}
