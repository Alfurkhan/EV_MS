package com.zukunftai.evidyalaya.controller;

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
    public List<FacultyGradeAssignmentResponse> getAll() {
        return service.getAll();
    }

    @PostMapping(consumes = "application/json")
    @PreAuthorize("hasRole('ADMIN')")
    @ResponseStatus(HttpStatus.CREATED)
    public List<FacultyGradeAssignmentResponse> create(@Valid @RequestBody FacultyGradeAssignmentRequest request) {
        return service.create(request);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) {
        service.delete(id);
    }

    @GetMapping("/my")
    @PreAuthorize("hasRole('FACULTY')")
    public List<FacultyGradeAssignmentResponse> getMyAssignments() {
        return service.getForCurrentFaculty();
    }
}
