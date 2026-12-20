package com.zukunftai.evidyalaya.controller;

import com.zukunftai.evidyalaya.model.SubjectCreationRequestCreate;
import com.zukunftai.evidyalaya.model.SubjectCreationRequestResponse;
import com.zukunftai.evidyalaya.model.SubjectCreationRequestReview;
import com.zukunftai.evidyalaya.service.SubjectCreationRequestService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping(path = "/subject-creation-requests", produces = "application/json")
@RequiredArgsConstructor
public class SubjectCreationRequestController {
    private final SubjectCreationRequestService service;

    @PostMapping
    @PreAuthorize("hasRole('FACULTY')")
    public ResponseEntity<SubjectCreationRequestResponse> submit(@Valid @RequestBody SubjectCreationRequestCreate request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.submit(request));
    }

    @GetMapping("/my")
    @PreAuthorize("hasRole('FACULTY')")
    public ResponseEntity<List<SubjectCreationRequestResponse>> getMine() {
        return ResponseEntity.ok(service.getMine());
    }

    @GetMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<SubjectCreationRequestResponse>> getAll() {
        return ResponseEntity.ok(service.getAll());
    }

    @PostMapping("/{id}/approve")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<SubjectCreationRequestResponse> approve(
            @PathVariable Long id, @Valid @RequestBody SubjectCreationRequestReview request) {
        return ResponseEntity.ok(service.approve(id, request));
    }

    @PostMapping("/{id}/reject")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<SubjectCreationRequestResponse> reject(
            @PathVariable Long id, @Valid @RequestBody SubjectCreationRequestReview request) {
        return ResponseEntity.ok(service.reject(id, request.rejectionReason()));
    }
}
