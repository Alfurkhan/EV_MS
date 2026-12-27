package com.zukunftai.evidyalaya.service.impl;

import com.zukunftai.evidyalaya.database.SchoolSetting;
import com.zukunftai.evidyalaya.database.User;
import com.zukunftai.evidyalaya.exception.APIException;
import com.zukunftai.evidyalaya.repository.SchoolSettingAuditRepository;
import com.zukunftai.evidyalaya.repository.SchoolSettingRepository;
import com.zukunftai.evidyalaya.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class SchoolSettingsServiceImplTest {

    @Mock
    private SchoolSettingRepository settingsRepository;

    @Mock
    private SchoolSettingAuditRepository auditRepository;

    @Mock
    private UserRepository userRepository;

    private SchoolSettingsServiceImpl service;
    private User admin;

    @BeforeEach
    void setUp() {
        service = new SchoolSettingsServiceImpl(
                settingsRepository, auditRepository, userRepository
        );
        admin = new User();
        admin.setId(42L);
        when(userRepository.findById(42L)).thenReturn(Optional.of(admin));
    }

    @Test
    void updateSettingsPersistsValueAndCreatesAuditEntry() {
        when(settingsRepository.findById("school.name")).thenReturn(Optional.empty());
        when(settingsRepository.save(any(SchoolSetting.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
        when(settingsRepository.findAll()).thenReturn(List.of(
                SchoolSetting.builder()
                        .settingKey("school.name")
                        .settingValue("North Star School")
                        .build()
        ));

        Map<String, String> result = service.updateSettings(
                Map.of("school.name", "North Star School"), 42L
        );

        assertEquals("North Star School", result.get("school.name"));

        ArgumentCaptor<SchoolSetting> settingCaptor =
                ArgumentCaptor.forClass(SchoolSetting.class);
        verify(settingsRepository).save(settingCaptor.capture());
        assertEquals("school.name", settingCaptor.getValue().getSettingKey());
        assertEquals("North Star School", settingCaptor.getValue().getSettingValue());
        assertSame(admin, settingCaptor.getValue().getUpdatedBy());

        ArgumentCaptor<com.zukunftai.evidyalaya.database.SchoolSettingAudit> auditCaptor =
                ArgumentCaptor.forClass(com.zukunftai.evidyalaya.database.SchoolSettingAudit.class);
        verify(auditRepository).save(auditCaptor.capture());
        assertEquals("school.name", auditCaptor.getValue().getSettingKey());
        assertEquals("North Star School", auditCaptor.getValue().getNewValue());
        assertSame(admin, auditCaptor.getValue().getChangedBy());
    }


    @Test
    void updateSettingsPersistsSchoolAboutAndCreatesAuditEntry() {
        when(settingsRepository.findById("school.about")).thenReturn(Optional.empty());
        when(settingsRepository.save(any(SchoolSetting.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
        when(settingsRepository.findAll()).thenReturn(List.of(
                SchoolSetting.builder()
                        .settingKey("school.about")
                        .settingValue("A welcoming learning community.")
                        .build()
        ));

        Map<String, String> result = service.updateSettings(
                Map.of("school.about", "A welcoming learning community."), 42L
        );

        assertEquals("A welcoming learning community.", result.get("school.about"));

        ArgumentCaptor<SchoolSetting> settingCaptor =
                ArgumentCaptor.forClass(SchoolSetting.class);
        verify(settingsRepository).save(settingCaptor.capture());
        assertEquals("school.about", settingCaptor.getValue().getSettingKey());
        assertEquals("A welcoming learning community.", settingCaptor.getValue().getSettingValue());

        ArgumentCaptor<com.zukunftai.evidyalaya.database.SchoolSettingAudit> auditCaptor =
                ArgumentCaptor.forClass(com.zukunftai.evidyalaya.database.SchoolSettingAudit.class);
        verify(auditRepository).save(auditCaptor.capture());
        assertEquals("school.about", auditCaptor.getValue().getSettingKey());
        assertEquals("A welcoming learning community.", auditCaptor.getValue().getNewValue());
    }

    @Test
    void updateSettingsRejectsUnknownKeys() {
        APIException exception = assertThrows(APIException.class,
                () -> service.updateSettings(Map.of("unknown.setting", "value"), 42L));

        assertEquals("UNSUPPORTED_SETTING", exception.getResponseErrorCode());
        verify(settingsRepository, never()).save(any());
        verify(auditRepository, never()).save(any());
    }

    @Test
    void updateSettingsRejectsInvalidBooleanValues() {
        APIException exception = assertThrows(APIException.class,
                () -> service.updateSettings(
                        Map.of("notifications.email.enabled", "sometimes"), 42L
                ));

        assertEquals("INVALID_BOOLEAN_SETTING", exception.getResponseErrorCode());
        verify(settingsRepository, never()).save(any());
    }

    @Test
    void updateSettingsRejectsOutOfRangeAttendanceThreshold() {
        APIException exception = assertThrows(APIException.class,
                () -> service.updateSettings(
                        Map.of("attendance.minimumPercentage", "125"), 42L
                ));

        assertEquals("INVALID_NUMERIC_SETTING", exception.getResponseErrorCode());
        verify(settingsRepository, never()).save(any());
    }
    @Test
    void updateSettingsAcceptsValidPercentageGradingScale() {
        when(settingsRepository.findById("academic.gradingScale")).thenReturn(Optional.empty());
        when(settingsRepository.save(any(SchoolSetting.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(settingsRepository.findAll()).thenReturn(List.of());

        String scale = """
                {"mode":"PERCENTAGE","percentageBands":[{"minPercentage":0,"maxPercentage":49.99,"grade":"F"},{"minPercentage":50,"maxPercentage":100,"grade":"A"}],"gpaBands":[{"minPercentage":0,"maxPercentage":100,"grade":"A","points":10}],"maximumGpa":10}
                """;
        service.updateSettings(Map.of("academic.gradingScale", scale), 42L);
        verify(settingsRepository).save(any(SchoolSetting.class));
    }

    @Test
    void updateSettingsRejectsOverlappingGradingBands() {
        String scale = """
                {"mode":"PERCENTAGE","percentageBands":[{"minPercentage":0,"maxPercentage":60,"grade":"B"},{"minPercentage":50,"maxPercentage":100,"grade":"A"}],"gpaBands":[{"minPercentage":0,"maxPercentage":100,"grade":"A","points":10}],"maximumGpa":10}
                """;
        APIException exception = assertThrows(APIException.class,
                () -> service.updateSettings(Map.of("academic.gradingScale", scale), 42L));
        assertEquals("INVALID_GRADING_SCALE", exception.getResponseErrorCode());
        verify(settingsRepository, never()).save(any());
    }
    @Test
    void updateSettingsAcceptsValidThemeConfiguration() {
        when(settingsRepository.findById("theme.palette")).thenReturn(Optional.empty());
        when(settingsRepository.findById("theme.primaryColor")).thenReturn(Optional.empty());
        when(settingsRepository.findById("theme.accentColor")).thenReturn(Optional.empty());
        when(settingsRepository.save(any(SchoolSetting.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
        when(settingsRepository.findAll()).thenReturn(List.of());

        service.updateSettings(Map.of(
                "theme.palette", "ocean-blue",
                "theme.primaryColor", "#2563EB",
                "theme.accentColor", "#0D9488"
        ), 42L);

        verify(settingsRepository, times(3)).save(any(SchoolSetting.class));
        verify(auditRepository, times(3)).save(any());
    }

    @Test
    void updateSettingsRejectsUnsupportedThemePalette() {
        APIException exception = assertThrows(APIException.class,
                () -> service.updateSettings(Map.of("theme.palette", "neon-pink"), 42L));

        assertEquals("INVALID_THEME_PALETTE", exception.getResponseErrorCode());
        verify(settingsRepository, never()).save(any());
        verify(auditRepository, never()).save(any());
    }

    @Test
    void updateSettingsRejectsInvalidThemeHexColor() {
        APIException exception = assertThrows(APIException.class,
                () -> service.updateSettings(Map.of("theme.primaryColor", "blue"), 42L));

        assertEquals("INVALID_THEME_COLOR", exception.getResponseErrorCode());
        verify(settingsRepository, never()).save(any());
        verify(auditRepository, never()).save(any());
    }

}
