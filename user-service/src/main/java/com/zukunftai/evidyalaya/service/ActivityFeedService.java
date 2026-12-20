package com.zukunftai.evidyalaya.service;

import com.zukunftai.evidyalaya.database.*;
import com.zukunftai.evidyalaya.model.ActivityFeedItemResponse;
import com.zukunftai.evidyalaya.repository.*;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.*;

@Service
@Transactional
public class ActivityFeedService {
    private final ActivityEventRepository eventRepository;
    private final ActivityEventRecipientRepository recipientRepository;
    private final UserRepository userRepository;

    public ActivityFeedService(ActivityEventRepository eventRepository,
                               ActivityEventRecipientRepository recipientRepository,
                               UserRepository userRepository) {
        this.eventRepository = eventRepository;
        this.recipientRepository = recipientRepository;
        this.userRepository = userRepository;
    }

    /**
     * Records a meaningful domain event for its explicit audience and all active
     * administrators. The actor is also included so their own work appears in
     * their role-specific feed. This is intentionally independent of notifications.
     */
    public void record(String eventType, String title, String description,
                       String targetUrl, Collection<User> audience) {
        User actor = currentActor();
        String actorName = actor == null || actor.getFullName() == null || actor.getFullName().isBlank()
                ? "System" : actor.getFullName();
        String actorRole = actor == null ? "SYSTEM" : actor.getRoles().stream()
                .map(role -> role.getName().name()).sorted().findFirst().orElse("UNKNOWN");

        ActivityEvent event = eventRepository.save(ActivityEvent.builder()
                .eventType(eventType)
                .actorName(actorName)
                .actorRole(actorRole)
                .title(title)
                .description(description)
                .targetUrl(targetUrl)
                .occurredAt(Instant.now())
                .build());

        Map<Long, User> recipients = new LinkedHashMap<>();
        if (actor != null && actor.getId() != null) recipients.put(actor.getId(), actor);
        if (audience != null) {
            audience.stream().filter(Objects::nonNull).filter(user -> user.getId() != null)
                    .forEach(user -> recipients.putIfAbsent(user.getId(), user));
        }
        userRepository.findDistinctByRoles_NameAndAccountEnabledTrueAndAccountDeletedFalse(RoleName.ROLE_ADMIN).stream()
                .filter(user -> user.getId() != null)
                .forEach(user -> recipients.putIfAbsent(user.getId(), user));

        List<ActivityEventRecipient> links = recipients.values().stream()
                .map(user -> ActivityEventRecipient.builder().event(event).user(user).build())
                .toList();
        if (!links.isEmpty()) recipientRepository.saveAll(links);
    }

    /**
     * Records an event for a narrowly scoped audience without adding the actor
     * or school administrators. Use this for personal records such as a
     * student's own attendance result.
     */
    public void recordForUsers(String eventType, String title, String description,
                               String targetUrl, Collection<User> audience) {
        User actor = currentActor();
        String actorName = actor == null || actor.getFullName() == null || actor.getFullName().isBlank()
                ? "System" : actor.getFullName();
        String actorRole = actor == null ? "SYSTEM" : actor.getRoles().stream()
                .map(role -> role.getName().name()).sorted().findFirst().orElse("UNKNOWN");
        ActivityEvent event = eventRepository.save(ActivityEvent.builder()
                .eventType(eventType).actorName(actorName).actorRole(actorRole)
                .title(title).description(description).targetUrl(targetUrl)
                .occurredAt(Instant.now()).build());
        if (audience == null || audience.isEmpty()) return;
        Map<Long, User> recipients = new LinkedHashMap<>();
        audience.stream().filter(Objects::nonNull).filter(user -> user.getId() != null)
                .forEach(user -> recipients.putIfAbsent(user.getId(), user));
        recipientRepository.saveAll(recipients.values().stream()
                .map(user -> ActivityEventRecipient.builder().event(event).user(user).build()).toList());
    }

    @Transactional(readOnly = true)
    public List<ActivityFeedItemResponse> getRecentForCurrentUser() {
        User user = currentActor();
        if (user == null) return List.of();
        return recipientRepository.findByUser_IdOrderByEvent_OccurredAtDesc(user.getId(), PageRequest.of(0, 15))
                .stream().map(link -> {
                    ActivityEvent event = link.getEvent();
                    return new ActivityFeedItemResponse(event.getId(), event.getEventType(),
                            event.getActorName(), event.getActorRole(), event.getTitle(),
                            event.getDescription(), event.getTargetUrl(), event.getOccurredAt());
                }).toList();
    }

    private User currentActor() {
        var authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated()
                || authentication.getName() == null || "anonymousUser".equals(authentication.getName())) {
            return null;
        }
        return userRepository.findByUsername(authentication.getName()).orElse(null);
    }
}
