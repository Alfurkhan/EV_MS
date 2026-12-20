package com.zukunftai.evidyalaya.controller;

import com.zukunftai.evidyalaya.model.ActivityFeedItemResponse;
import com.zukunftai.evidyalaya.service.ActivityFeedService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping(path = "/activity-feed", produces = "application/json")
@RequiredArgsConstructor
public class ActivityFeedController {
    private final ActivityFeedService service;

    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN','FACULTY','STUDENT')")
    public List<ActivityFeedItemResponse> getRecent() {
        return service.getRecentForCurrentUser();
    }
}
