package com.zukunftai.evidyalaya.controller;

import com.zukunftai.evidyalaya.model.ReportData;
import com.zukunftai.evidyalaya.service.impl.ReportService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/reports")
@RequiredArgsConstructor
public class ReportController {
    private static final MediaType XLSX_MEDIA_TYPE = MediaType.parseMediaType(
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    private final ReportService reportService;
    private final com.zukunftai.evidyalaya.service.impl.AcademicPerformanceReportService academicPerformanceReportService;


    @GetMapping("/assignments")
    @PreAuthorize("hasAnyRole('ADMIN', 'FACULTY')")
    public ReportData getAssignmentReport(
            @RequestParam(required = false) Long academicYearId,
            @RequestParam(required = false) Long gradeId,
            @RequestParam(required = false) Long sectionId,
            @RequestParam(required = false) Long subjectId,
            @RequestParam(required = false) Long facultyId,
            @RequestParam(required = false) Long assignmentId,
            @RequestParam(required = false) java.time.LocalDate startDate,
            @RequestParam(required = false) java.time.LocalDate endDate,
            @RequestParam(required = false) String assignmentStatus,
            @RequestParam(required = false) String submissionStatus) {
        return reportService.getAssignmentReport(academicYearId, gradeId, sectionId, subjectId, facultyId,
                assignmentId, startDate, endDate, assignmentStatus, submissionStatus);
    }

    @GetMapping("/assignments/export")
    @PreAuthorize("hasAnyRole('ADMIN', 'FACULTY')")
    public ResponseEntity<byte[]> exportAssignmentReport(
            @RequestParam(required = false) Long academicYearId,
            @RequestParam(required = false) Long gradeId,
            @RequestParam(required = false) Long sectionId,
            @RequestParam(required = false) Long subjectId,
            @RequestParam(required = false) Long facultyId,
            @RequestParam(required = false) Long assignmentId,
            @RequestParam(required = false) java.time.LocalDate startDate,
            @RequestParam(required = false) java.time.LocalDate endDate,
            @RequestParam(required = false) String assignmentStatus,
            @RequestParam(required = false) String submissionStatus,
            @RequestParam(defaultValue = "pdf") String format,
            @RequestParam(defaultValue = "false") boolean watermark) {
        ReportData data = reportService.getAssignmentReport(academicYearId, gradeId, sectionId, subjectId, facultyId,
                assignmentId, startDate, endDate, assignmentStatus, submissionStatus);
        return documentResponse(reportService.exportCustomReport(data, format, watermark), format, "assignment-report");
    }

    @GetMapping("/timetable")
    @PreAuthorize("hasAnyRole('ADMIN', 'FACULTY')")
    public ReportData getTimetableReport(
            @RequestParam(required = false) Long academicYearId,
            @RequestParam(required = false) Long gradeId,
            @RequestParam(required = false) Long sectionId,
            @RequestParam(required = false) Long facultyId,
            @RequestParam(required = false) String dayOfWeek,
            @RequestParam(required = false) String classType,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String active) {
        return reportService.getTimetableReport(academicYearId, gradeId, sectionId, facultyId, dayOfWeek, classType, status, active);
    }

    @GetMapping("/timetable/export")
    @PreAuthorize("hasAnyRole('ADMIN', 'FACULTY')")
    public ResponseEntity<byte[]> exportTimetableReport(
            @RequestParam(required = false) Long academicYearId,
            @RequestParam(required = false) Long gradeId,
            @RequestParam(required = false) Long sectionId,
            @RequestParam(required = false) Long facultyId,
            @RequestParam(required = false) String dayOfWeek,
            @RequestParam(required = false) String classType,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String active,
            @RequestParam(defaultValue = "pdf") String format,
            @RequestParam(defaultValue = "false") boolean watermark) {
        byte[] document = reportService.exportTimetableReport(academicYearId, gradeId, sectionId, facultyId, dayOfWeek, classType, status, active, format, watermark);
        return documentResponse(document, format, "timetable-report");
    }

@GetMapping("/attendance")
    @PreAuthorize("hasAnyRole('ADMIN', 'FACULTY')")
    public ReportData getAttendanceReport(
            @RequestParam(required = false) Long academicYearId,
            @RequestParam(required = false) Long gradeId,
            @RequestParam(required = false) Long sectionId,
            @RequestParam(required = false) java.time.LocalDate startDate,
            @RequestParam(required = false) java.time.LocalDate endDate,
            @RequestParam(required = false) String status) {
        return reportService.getAttendanceReport(academicYearId, gradeId, sectionId, startDate, endDate, status);
    }

    @GetMapping("/attendance/export")
    @PreAuthorize("hasAnyRole('ADMIN', 'FACULTY')")
    public ResponseEntity<byte[]> exportAttendanceReport(
            @RequestParam(required = false) Long academicYearId,
            @RequestParam(required = false) Long gradeId,
            @RequestParam(required = false) Long sectionId,
            @RequestParam(required = false) java.time.LocalDate startDate,
            @RequestParam(required = false) java.time.LocalDate endDate,
            @RequestParam(required = false) String status,
            @RequestParam(defaultValue = "pdf") String format,
            @RequestParam(defaultValue = "false") boolean watermark) {
        byte[] document = reportService.exportAttendanceReport(academicYearId, gradeId, sectionId, startDate, endDate, status, format, watermark);
        return documentResponse(document, format, "attendance-report");
    }

    @GetMapping("/student-roster")
    @PreAuthorize("hasAnyRole('ADMIN', 'FACULTY')")
    public ReportData getStudentRoster(
            @RequestParam(required = false) Long academicYearId,
            @RequestParam(required = false) Long gradeId,
            @RequestParam(required = false) Long sectionId) {
        return reportService.getStudentRoster(academicYearId, gradeId, sectionId);
    }

    @GetMapping("/student-roster/export")
    @PreAuthorize("hasAnyRole('ADMIN', 'FACULTY')")
    public ResponseEntity<byte[]> exportStudentRoster(
            @RequestParam(required = false) Long academicYearId,
            @RequestParam(required = false) Long gradeId,
            @RequestParam(required = false) Long sectionId,
            @RequestParam(defaultValue = "pdf") String format,
            @RequestParam(defaultValue = "false") boolean watermark) {
        byte[] document = reportService.exportStudentRoster(academicYearId, gradeId, sectionId, format, watermark);
        return documentResponse(document, format, "student-roster");
    }

    @GetMapping("/faculty-directory")
    @PreAuthorize("hasRole('ADMIN')")
    public ReportData getFacultyDirectory(
            @RequestParam(required = false) Long subjectId,
            @RequestParam(required = false) String accountStatus) {
        return reportService.getFacultyDirectory(subjectId, accountStatus);
    }

    @GetMapping("/faculty-directory/export")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<byte[]> exportFacultyDirectory(
            @RequestParam(required = false) Long subjectId,
            @RequestParam(required = false) String accountStatus,
            @RequestParam(defaultValue = "pdf") String format,
            @RequestParam(defaultValue = "false") boolean watermark) {
        return documentResponse(reportService.exportFacultyDirectory(subjectId, accountStatus, format, watermark), format, "faculty-directory");
    }

    @GetMapping("/my-class-scope")
    @PreAuthorize("hasRole('FACULTY')")
    public java.util.List<ReportService.FacultyReportScopeOption> getFacultyReportScope(
            @RequestParam(required = false) Long academicYearId,
            @RequestParam(required = false) String reportKind) {
        return reportService.getFacultyReportScope(academicYearId, reportKind);
    }

    @GetMapping("/my-class-strength")
    @PreAuthorize("hasRole('FACULTY')")
    public ReportData getFacultyClassStrength(
            @RequestParam(required = false) Long academicYearId,
            @RequestParam(required = false) Long gradeId,
            @RequestParam(required = false) Long sectionId) {
        return reportService.getFacultyClassStrength(academicYearId, gradeId, sectionId);
    }

    @GetMapping("/my-class-strength/export")
    @PreAuthorize("hasRole('FACULTY')")
    public ResponseEntity<byte[]> exportFacultyClassStrength(
            @RequestParam(required = false) Long academicYearId,
            @RequestParam(required = false) Long gradeId,
            @RequestParam(required = false) Long sectionId,
            @RequestParam(defaultValue = "pdf") String format,
            @RequestParam(defaultValue = "false") boolean watermark) {
        return documentResponse(reportService.exportFacultyClassStrength(academicYearId, gradeId, sectionId, format, watermark), format, "my-class-strength");
    }

    @GetMapping("/academic-performance/{assessmentId}")
    @PreAuthorize("hasRole('ADMIN')")
    public ReportData getAcademicPerformanceReport(@PathVariable Long assessmentId) {
        return academicPerformanceReportService.preview(assessmentId);
    }

    @GetMapping("/academic-performance/{assessmentId}/export")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<byte[]> exportAcademicPerformanceReport(@PathVariable Long assessmentId,
            @RequestParam(defaultValue = "pdf") String format,
            @RequestParam(defaultValue = "false") boolean watermark) {
        return documentResponse(academicPerformanceReportService.export(assessmentId, format, watermark), format, "academic-performance-report");
    }

    @GetMapping("/academic-performance/faculty/{assessmentId}")
    @PreAuthorize("hasRole('FACULTY')")
    public ReportData getFacultyAcademicPerformanceReport(@PathVariable Long assessmentId) {
        return academicPerformanceReportService.previewForFaculty(assessmentId);
    }

    @GetMapping("/academic-performance/faculty/{assessmentId}/export")
    @PreAuthorize("hasRole('FACULTY')")
    public ResponseEntity<byte[]> exportFacultyAcademicPerformanceReport(@PathVariable Long assessmentId,
            @RequestParam(defaultValue = "pdf") String format,
            @RequestParam(defaultValue = "false") boolean watermark) {
        return documentResponse(academicPerformanceReportService.exportForFaculty(assessmentId, format, watermark), format, "academic-performance-report");
    }

    private ResponseEntity<byte[]> documentResponse(byte[] content, String format, String fileName) {
        String extension = format != null && (format.equalsIgnoreCase("xlsx") || format.equalsIgnoreCase("excel"))
                ? "xlsx" : "pdf";
        MediaType mediaType = extension.equals("xlsx") ? XLSX_MEDIA_TYPE : MediaType.APPLICATION_PDF;
        return ResponseEntity.ok()
                .contentType(mediaType)
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + fileName + "." + extension + "\"")
                .body(content);
    }
}
