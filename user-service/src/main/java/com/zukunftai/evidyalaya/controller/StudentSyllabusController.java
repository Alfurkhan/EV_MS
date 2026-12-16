package com.zukunftai.evidyalaya.controller;

import com.zukunftai.evidyalaya.service.impl.SyllabusTrackerService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping(path = "/syllabus/student", produces = MediaType.APPLICATION_JSON_VALUE)
@RequiredArgsConstructor
@PreAuthorize("hasRole('STUDENT')")
public class StudentSyllabusController {
    private final SyllabusTrackerService syllabusService;

    @GetMapping("/subjects/{subjectId}")
    public SyllabusTrackerService.SyllabusResponse getForSubject(@PathVariable Long subjectId) {
        return syllabusService.getForStudent(subjectId);
    }
}
