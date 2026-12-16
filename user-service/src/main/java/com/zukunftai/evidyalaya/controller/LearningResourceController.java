package com.zukunftai.evidyalaya.controller;

import com.zukunftai.evidyalaya.service.impl.LearningResourceService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

@RestController
@RequestMapping(path = "/learning-resources/faculty", produces = MediaType.APPLICATION_JSON_VALUE)
@RequiredArgsConstructor
@PreAuthorize("hasRole('FACULTY')")
public class LearningResourceController {
    private final LearningResourceService learningResourceService;

    @GetMapping
    public List<LearningResourceService.ResourceResponse> listForUnit(
            @RequestParam Long syllabusId, @RequestParam Long unitId) {
        return learningResourceService.listForUnit(syllabusId, unitId);
    }

    @PostMapping(path = "/file", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public LearningResourceService.ResourceResponse upload(
            @RequestParam Long syllabusId,
            @RequestParam Long unitId,
            @RequestParam String title,
            @RequestParam(required = false) String description,
            @RequestParam("file") MultipartFile file) {
        return learningResourceService.upload(syllabusId, unitId, title, description, file);
    }

    @PostMapping("/link")
    public LearningResourceService.ResourceResponse addLink(@RequestBody LinkRequest request) {
        return learningResourceService.addLink(request.syllabusId(), request.unitId(),
                request.title(), request.description(), request.url());
    }

    @PutMapping("/{resourceId}")
    public LearningResourceService.ResourceResponse update(
            @PathVariable Long resourceId, @RequestBody UpdateRequest request) {
        return learningResourceService.update(resourceId, request.title(), request.description());
    }

    @PutMapping("/{resourceId}/publication")
    public LearningResourceService.ResourceResponse setPublication(
            @PathVariable Long resourceId, @RequestBody PublicationRequest request) {
        return learningResourceService.publish(resourceId, request.published());
    }

    @DeleteMapping("/{resourceId}")
    public void delete(@PathVariable Long resourceId) {
        learningResourceService.delete(resourceId);
    }

    public record LinkRequest(Long syllabusId, Long unitId, String title, String description, String url) {}
    public record UpdateRequest(String title, String description) {}
    public record PublicationRequest(boolean published) {}
}
