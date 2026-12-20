package com.zukunftai.evidyalaya.controller;

import com.zukunftai.evidyalaya.service.impl.LearningResourceService;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.InputStreamResource;
import org.springframework.core.io.Resource;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.List;

@RestController
@RequestMapping(path = "/learning-resources/student", produces = MediaType.APPLICATION_JSON_VALUE)
@RequiredArgsConstructor
@PreAuthorize("hasRole('STUDENT')")
public class StudentLearningResourceController {
    private final LearningResourceService learningResourceService;

    @GetMapping("/subjects/{subjectId}")
    public List<LearningResourceService.StudentResourceResponse> listPublished(
            @PathVariable Long subjectId) {
        return learningResourceService.listPublishedForStudent(subjectId);
    }

    @GetMapping("/{resourceId}/file")
    public ResponseEntity<Resource> getFile(@PathVariable Long resourceId) throws IOException {
        LearningResourceService.FileDownload file = learningResourceService.getFileForStudent(resourceId);
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(file.contentType()))
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.inline()
                        .filename(file.originalName(), StandardCharsets.UTF_8).build().toString())
                .body(new InputStreamResource(Files.newInputStream(file.path())));
    }
}
