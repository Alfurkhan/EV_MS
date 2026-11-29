package com.zukunftai.evidyalaya.service.impl;

import com.zukunftai.evidyalaya.database.Role;
import com.zukunftai.evidyalaya.database.RoleName;
import com.zukunftai.evidyalaya.database.User;
import com.zukunftai.evidyalaya.database.AcademicYear;
import com.zukunftai.evidyalaya.database.Assignment;
import com.zukunftai.evidyalaya.database.AssignmentStatus;
import com.zukunftai.evidyalaya.database.AssignmentSubmission;
import com.zukunftai.evidyalaya.repository.AttendanceRepository;
import com.zukunftai.evidyalaya.repository.ClassSessionRepository;
import com.zukunftai.evidyalaya.repository.*;
import com.zukunftai.evidyalaya.service.SchoolSettingsService;
import com.zukunftai.evidyalaya.service.UserService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.apache.pdfbox.Loader;
import org.apache.poi.ss.usermodel.WorkbookFactory;
import java.io.ByteArrayInputStream;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;
import java.time.LocalDate;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.lenient;

@ExtendWith(MockitoExtension.class)
class ReportServiceTest {
    @Mock private UserRepository userRepository;
    @Mock private StudentEnrollmentRepository enrollmentRepository;
    @Mock private AcademicYearRepository academicYearRepository;
    @Mock private GradeRepository gradeRepository;
    @Mock private SectionRepository sectionRepository;
    @Mock private SubjectRepository subjectRepository;
    @Mock private TimetableRepository timetableRepository;
    @Mock private AttendanceRepository attendanceRepository;
    @Mock private ClassSessionRepository classSessionRepository;
    @Mock private AssignmentRepository assignmentRepository;
    @Mock private AssignmentSubmissionRepository assignmentSubmissionRepository;
    @Mock private SchoolSettingsService schoolSettingsService;
    @Mock private UserService userService;
    @Mock private SchoolBrandingStorageService brandingStorageService;

    @InjectMocks private ReportService reportService;

    @BeforeEach
    void setUp() {
        User admin = User.builder()
                .id(1L)
                .fullName("Report Test Admin")
                .roles(Set.of(new Role(1L, RoleName.ROLE_ADMIN)))
                .build();
        when(userService.getPrincipal()).thenReturn(admin);
        lenient().when(userRepository.findAll()).thenReturn(List.of());
        lenient().when(subjectRepository.findAllWithFaculties()).thenReturn(List.of());
        lenient().when(schoolSettingsService.getSettings()).thenReturn(Map.of(
                "school.name", "Example School",
                "school.tagline", "Learning together",
                "school.address", "123 School Road",
                "school.phone", "1234567890",
                "school.email", "office@example.test",
                "school.website", "https://example.test",
                "theme.primaryColor", "#0D9488",
                "theme.accentColor", "#D97706"
        ));
    }

    @Test
    void facultyScopeOnlyReturnsApprovedActiveAssignedSections() {
        AcademicYear year = AcademicYear.builder().id(9L).name("2026-2027")
                .startDate(LocalDate.of(2026, 6, 1)).endDate(LocalDate.of(2027, 3, 31)).active(true).build();
        User faculty = User.builder().id(2L).fullName("Assigned Faculty")
                .roles(Set.of(new Role(2L, RoleName.ROLE_FACULTY))).build();
        var grade = org.mockito.Mockito.mock(com.zukunftai.evidyalaya.database.Grade.class);
        var section = org.mockito.Mockito.mock(com.zukunftai.evidyalaya.database.Section.class);
        var timetable = org.mockito.Mockito.mock(com.zukunftai.evidyalaya.database.Timetable.class);
        when(userService.getPrincipal()).thenReturn(faculty);
        when(academicYearRepository.findById(9L)).thenReturn(Optional.of(year));
        when(grade.getId()).thenReturn(5L);
        when(grade.getName()).thenReturn("Grade 10");
        when(grade.isActive()).thenReturn(true);
        when(section.getId()).thenReturn(6L);
        when(section.getName()).thenReturn("A");
        when(section.isActive()).thenReturn(true);
        when(timetable.getAcademicYear()).thenReturn(year);
        when(timetable.getGrade()).thenReturn(grade);
        when(timetable.getSection()).thenReturn(section);
        when(section.getGrade()).thenReturn(grade);
        when(timetableRepository.findByFacultyAndStatusAndActiveTrue(faculty,
                com.zukunftai.evidyalaya.database.TimetableStatus.APPROVED)).thenReturn(List.of(timetable));
        when(gradeRepository.findById(5L)).thenReturn(Optional.of(grade));
        when(sectionRepository.findById(6L)).thenReturn(Optional.of(section));

        var scope = reportService.getFacultyReportScope(9L, "attendance");

        assertEquals(1, scope.size());
        assertEquals(5L, scope.get(0).gradeId());
        assertEquals("Grade 10", scope.get(0).gradeName());
        assertEquals(6L, scope.get(0).sectionId());
        assertEquals("A", scope.get(0).sectionName());
    }

    @Test
    void facultyClassStrengthAllowsOtherActiveSectionsWithinAuthorizedGrade() {
        AcademicYear year = AcademicYear.builder().id(9L).name("2026-2027")
                .startDate(LocalDate.of(2026, 6, 1)).endDate(LocalDate.of(2027, 3, 31)).active(true).build();
        User faculty = User.builder().id(2L).fullName("Assigned Faculty")
                .roles(Set.of(new Role(2L, RoleName.ROLE_FACULTY))).build();
        var grade = org.mockito.Mockito.mock(com.zukunftai.evidyalaya.database.Grade.class);
        var assignedSection = org.mockito.Mockito.mock(com.zukunftai.evidyalaya.database.Section.class);
        var selectedSectionB = org.mockito.Mockito.mock(com.zukunftai.evidyalaya.database.Section.class);
        var timetable = org.mockito.Mockito.mock(com.zukunftai.evidyalaya.database.Timetable.class);
        when(userService.getPrincipal()).thenReturn(faculty);
        when(academicYearRepository.findById(9L)).thenReturn(Optional.of(year));
        when(grade.getId()).thenReturn(5L);
        when(grade.getName()).thenReturn("Grade 10");
        when(grade.isActive()).thenReturn(true);
        when(grade.getAcademicYear()).thenReturn(year);
        when(assignedSection.getId()).thenReturn(6L);
        when(assignedSection.isActive()).thenReturn(true);
        when(selectedSectionB.getId()).thenReturn(7L);
        when(selectedSectionB.getName()).thenReturn("B");
        when(selectedSectionB.isActive()).thenReturn(true);
        when(selectedSectionB.getGrade()).thenReturn(grade);
        when(timetable.getAcademicYear()).thenReturn(year);
        when(timetable.getGrade()).thenReturn(grade);
        when(timetable.getSection()).thenReturn(assignedSection);
        when(timetableRepository.findByFacultyAndStatusAndActiveTrue(faculty,
                com.zukunftai.evidyalaya.database.TimetableStatus.APPROVED)).thenReturn(List.of(timetable));
        when(gradeRepository.findById(5L)).thenReturn(Optional.of(grade));
        when(sectionRepository.findById(7L)).thenReturn(Optional.of(selectedSectionB));
        when(enrollmentRepository.countByAcademicYearAndGradeAndSectionAndActiveTrue(year, grade, selectedSectionB)).thenReturn(0L);
        when(enrollmentRepository.findByAcademicYearAndActiveTrue(year)).thenReturn(List.of());

        var report = reportService.getFacultyClassStrength(9L, 5L, 7L);

        assertEquals(List.of(List.of("Grade 10", "B", "0")), report.getRows());
        assertEquals("0", report.getSummary().get(2).getValue());
        assertEquals("Grade 10 · Section B Active Student Roster", report.getSections().get(0).getTitle());
        assertTrue(report.getSections().get(0).getRows().isEmpty());
    }

    @Test
    void facultyClassStrengthIncludesRosterDetailsForAuthorizedSection() throws Exception {
        AcademicYear year = AcademicYear.builder().id(9L).name("2026-2027")
                .startDate(LocalDate.of(2026, 6, 1)).endDate(LocalDate.of(2027, 3, 31)).active(true).build();
        User faculty = User.builder().id(2L).fullName("Assigned Faculty")
                .roles(Set.of(new Role(2L, RoleName.ROLE_FACULTY))).build();
        var grade = org.mockito.Mockito.mock(com.zukunftai.evidyalaya.database.Grade.class);
        var section = org.mockito.Mockito.mock(com.zukunftai.evidyalaya.database.Section.class);
        var timetable = org.mockito.Mockito.mock(com.zukunftai.evidyalaya.database.Timetable.class);
        var student = org.mockito.Mockito.mock(User.class);
        var enrollment = org.mockito.Mockito.mock(com.zukunftai.evidyalaya.database.StudentEnrollment.class);
        when(userService.getPrincipal()).thenReturn(faculty);
        when(academicYearRepository.findById(9L)).thenReturn(Optional.of(year));
        when(grade.getId()).thenReturn(5L);
        when(grade.getName()).thenReturn("Grade 10");
        when(grade.isActive()).thenReturn(true);
        when(grade.getAcademicYear()).thenReturn(year);
        when(section.getId()).thenReturn(6L);
        when(section.getName()).thenReturn("A");
        when(section.isActive()).thenReturn(true);
        when(timetable.getAcademicYear()).thenReturn(year);
        when(timetable.getGrade()).thenReturn(grade);
        when(timetable.getSection()).thenReturn(section);
        when(timetableRepository.findByFacultyAndStatusAndActiveTrue(faculty,
                com.zukunftai.evidyalaya.database.TimetableStatus.APPROVED)).thenReturn(List.of(timetable));
        when(gradeRepository.findById(5L)).thenReturn(Optional.of(grade));
        when(sectionRepository.findById(6L)).thenReturn(Optional.of(section));
        when(enrollmentRepository.countByAcademicYearAndGradeAndSectionAndActiveTrue(year, grade, section)).thenReturn(1L);
        when(enrollmentRepository.findByAcademicYearAndActiveTrue(year)).thenReturn(List.of(enrollment));
        when(enrollment.getGrade()).thenReturn(grade);
        when(enrollment.getSection()).thenReturn(section);
        when(enrollment.getStudent()).thenReturn(student);
        when(student.getUsername()).thenReturn("STU-101");
        when(student.getFullName()).thenReturn("Sample Student");
        when(student.getEmail()).thenReturn("student@example.test");
        when(student.getPhoneNumber()).thenReturn("1234567890");

        var report = reportService.getFacultyClassStrength(9L, 5L, 6L);

        assertEquals("My Class Strength & Student Roster · Grade: Grade 10 · Section: A", report.getReportTitle());
        assertEquals(List.of("Grade 10", "A", "1"), report.getRows().get(0));
        assertEquals("Assigned Faculty", report.getPreparedBy());
        assertEquals("Active Students", report.getSummary().get(2).getLabel());
        assertEquals("1", report.getSummary().get(2).getValue());
        assertEquals("Grade 10 · Section A Active Student Roster", report.getSections().get(0).getTitle());
        assertEquals(List.of("Student ID", "Student Name", "Email", "Phone"), report.getSections().get(0).getColumns());
        assertEquals(List.of("STU-101", "Sample Student", "student@example.test", "1234567890"), report.getSections().get(0).getRows().get(0));

        byte[] pdf = reportService.exportFacultyClassStrength(9L, 5L, 6L, "pdf");
        byte[] excel = reportService.exportFacultyClassStrength(9L, 5L, 6L, "xlsx");
        assertEquals("%PDF", new String(pdf, 0, 4));
        assertEquals("PK", new String(excel, 0, 2));
        try (var pdfDocument = Loader.loadPDF(pdf)) {
            assertEquals(1, pdfDocument.getNumberOfPages(), "Class-strength roster should fit on one page for this test dataset.");
        }
        try (var workbook = WorkbookFactory.create(new ByteArrayInputStream(excel))) {
            var sheet = workbook.getSheet("Report");
            assertTrue(sheet.getMergedRegions().stream().anyMatch(region ->
                    region.getFirstRow() == 0 && region.getFirstColumn() == 0 && region.getLastColumn() == 3),
                    "The report text header should span the left side while reserving the right side for the logo.");
            assertTrue(sheet.getMergedRegions().stream().anyMatch(region ->
                    region.getFirstRow() == 0 && region.getLastRow() == 4
                            && region.getFirstColumn() == 4 && region.getLastColumn() == 5),
                    "The logo area should be merged vertically across the five header rows.");
            assertEquals("Grade", sheet.getRow(8).getCell(0).getStringCellValue());
            assertEquals("Phone", sheet.getRow(8).getCell(5).getStringCellValue());
            assertEquals(24, sheet.getColumnWidth(2) / 256, "Student ID column should be readable.");
            assertEquals(36, sheet.getColumnWidth(4) / 256, "Email column should be wide enough for addresses.");
            assertEquals(18, sheet.getColumnWidth(5) / 256, "Phone column should have consistent sizing.");
        }
    }

    @Test
    void assignmentReportIncludesRoleScopedSubmissionDetailsAndBrandedExports() throws Exception {
        AcademicYear year = AcademicYear.builder().id(7L).name("2026-2027")
                .startDate(LocalDate.of(2026, 6, 1)).endDate(LocalDate.of(2027, 3, 31)).active(true).build();
        var grade = org.mockito.Mockito.mock(com.zukunftai.evidyalaya.database.Grade.class);
        var section = org.mockito.Mockito.mock(com.zukunftai.evidyalaya.database.Section.class);
        var subject = org.mockito.Mockito.mock(com.zukunftai.evidyalaya.database.Subject.class);
        var faculty = org.mockito.Mockito.mock(User.class);
        var student = org.mockito.Mockito.mock(User.class);
        var enrollment = org.mockito.Mockito.mock(com.zukunftai.evidyalaya.database.StudentEnrollment.class);
        var assignment = org.mockito.Mockito.mock(Assignment.class);
        var submission = org.mockito.Mockito.mock(AssignmentSubmission.class);
        var dueAt = java.time.LocalDateTime.of(2026, 6, 2, 12, 0);

        when(academicYearRepository.findById(7L)).thenReturn(Optional.of(year));
        when(assignmentRepository.findAllByOrderByCreatedAtDesc()).thenReturn(List.of(assignment));
        when(assignment.getId()).thenReturn(41L);
        when(assignment.getAcademicYear()).thenReturn(year);
        when(assignment.getGrade()).thenReturn(grade);
        when(assignment.getSection()).thenReturn(section);
        when(assignment.getSubject()).thenReturn(subject);
        when(assignment.getFaculty()).thenReturn(faculty);
        when(assignment.getTitle()).thenReturn("Fractions Worksheet");
        when(assignment.getStatus()).thenReturn(AssignmentStatus.PUBLISHED);
        when(assignment.getDueAt()).thenReturn(dueAt);
        when(grade.getId()).thenReturn(3L);
        when(grade.getName()).thenReturn("Grade 8");
        when(section.getId()).thenReturn(4L);
        when(section.getName()).thenReturn("B");
        when(subject.getName()).thenReturn("Mathematics");
        when(faculty.getFullName()).thenReturn("Assigned Teacher");
        when(student.getId()).thenReturn(10L);
        when(student.getUsername()).thenReturn("STU-010");
        when(student.getFullName()).thenReturn("Sample Student");
        when(enrollment.getGrade()).thenReturn(grade);
        when(enrollment.getSection()).thenReturn(section);
        when(enrollment.getStudent()).thenReturn(student);
        when(enrollmentRepository.findByAcademicYearAndActiveTrue(year)).thenReturn(List.of(enrollment));
        when(assignmentSubmissionRepository.findByAssignmentIn(List.of(assignment))).thenReturn(List.of(submission));
        when(submission.getAssignment()).thenReturn(assignment);
        when(submission.getStudent()).thenReturn(student);
        when(submission.getSubmittedAt()).thenReturn(java.time.Instant.parse("2026-06-03T08:00:00Z"));
        when(submission.getGradedAt()).thenReturn(java.time.Instant.parse("2026-06-04T08:00:00Z"));
        when(submission.getMarks()).thenReturn(new java.math.BigDecimal("8.00"));
        when(submission.getMaxMarks()).thenReturn(new java.math.BigDecimal("10.00"));

        var report = reportService.getAssignmentReport(7L, null, null, null, null, null,
                null, null, "ALL", "ALL");

        assertTrue(report.getReportTitle().startsWith("Assignment Report"));
        assertEquals("Example School", report.getSchool().getName());
        assertEquals("#0D9488", report.getSchool().getPrimaryColor());
        assertEquals(12, report.getColumns().size());
        assertEquals(1, report.getRows().size());
        assertEquals("STU-010", report.getRows().get(0).get(6));
        assertEquals("Late", report.getRows().get(0).get(8));
        assertEquals("Evaluated", report.getRows().get(0).get(10));
        assertEquals("8 / 10 (80%)", report.getRows().get(0).get(11));
        assertEquals("1", report.getSummary().stream().filter(metric -> metric.getLabel().equals("Late Submissions")).findFirst().orElseThrow().getValue());
        assertEquals("1", report.getSummary().stream().filter(metric -> metric.getLabel().equals("Evaluated")).findFirst().orElseThrow().getValue());

        byte[] pdf = reportService.exportCustomReport(report, "pdf");
        byte[] excel = reportService.exportCustomReport(report, "xlsx");
        assertEquals("%PDF", new String(pdf, 0, 4));
        assertEquals("PK", new String(excel, 0, 2));
        try (var workbook = WorkbookFactory.create(new ByteArrayInputStream(excel))) {
            var sheet = workbook.getSheet("Report");
            assertTrue(sheet.getRow(2).getCell(0).getStringCellValue().startsWith("Assignment Report"));
            assertEquals("Assignment", sheet.getRow(10).getCell(0).getStringCellValue());
            assertEquals("Result", sheet.getRow(10).getCell(11).getStringCellValue());
        }
    }

    @Test
    void facultyAssignmentReportOnlyIncludesAssignmentsOwnedByCurrentFaculty() {
        AcademicYear year = AcademicYear.builder().id(7L).name("2026-2027")
                .startDate(LocalDate.of(2026, 6, 1)).endDate(LocalDate.of(2027, 3, 31)).active(true).build();
        User faculty = User.builder().id(2L).fullName("Current Faculty")
                .roles(Set.of(new Role(2L, RoleName.ROLE_FACULTY))).build();
        var ownAssignment = org.mockito.Mockito.mock(Assignment.class);
        var otherAssignment = org.mockito.Mockito.mock(Assignment.class);
        var grade = org.mockito.Mockito.mock(com.zukunftai.evidyalaya.database.Grade.class);
        var section = org.mockito.Mockito.mock(com.zukunftai.evidyalaya.database.Section.class);
        var subject = org.mockito.Mockito.mock(com.zukunftai.evidyalaya.database.Subject.class);
        var otherFaculty = org.mockito.Mockito.mock(User.class);

        when(userService.getPrincipal()).thenReturn(faculty);
        when(academicYearRepository.findById(7L)).thenReturn(Optional.of(year));
        when(assignmentRepository.findAllByOrderByCreatedAtDesc()).thenReturn(List.of(ownAssignment, otherAssignment));
        for (Assignment assignment : List.of(ownAssignment, otherAssignment)) {
            when(assignment.getAcademicYear()).thenReturn(year);
            when(assignment.getGrade()).thenReturn(grade);
            when(assignment.getSection()).thenReturn(section);
            when(assignment.getSubject()).thenReturn(subject);
        }
        when(ownAssignment.getStatus()).thenReturn(AssignmentStatus.DRAFT);
        when(ownAssignment.getDueAt()).thenReturn(java.time.LocalDateTime.of(2026, 6, 10, 12, 0));
        when(ownAssignment.getId()).thenReturn(41L);
        when(ownAssignment.getTitle()).thenReturn("My Draft");
        when(ownAssignment.getFaculty()).thenReturn(faculty);
        when(otherAssignment.getId()).thenReturn(42L);
        when(otherAssignment.getFaculty()).thenReturn(otherFaculty);
        when(grade.getName()).thenReturn("Grade 8");
        when(section.getName()).thenReturn("B");
        when(subject.getName()).thenReturn("Mathematics");
        when(enrollmentRepository.findByAcademicYearAndActiveTrue(year)).thenReturn(List.of());
        when(assignmentSubmissionRepository.findByAssignmentIn(List.of(ownAssignment))).thenReturn(List.of());

        var report = reportService.getAssignmentReport(7L, null, null, null, null, null,
                null, null, "ALL", "ALL");

        assertEquals("Current Faculty", report.getPreparedBy());
        assertEquals("1", report.getSummary().get(0).getValue());
        assertEquals("My Draft", report.getRows().get(0).get(0));
        assertEquals("Not Published", report.getRows().get(0).get(8));
    }

    @Test
    void facultyDirectoryPreviewUsesSchoolIdentityAndTheme() {
        var report = reportService.getFacultyDirectory();

        assertEquals("Faculty Directory · All subjects · All account statuses", report.getReportTitle());
        assertEquals("Example School", report.getSchool().getName());
        assertEquals("#0D9488", report.getSchool().getPrimaryColor());
        assertEquals("#D97706", report.getSchool().getAccentColor());
        assertEquals(List.of("Faculty Name", "Email", "Phone", "Assigned Subjects", "Account", "Security"), report.getColumns());
        assertTrue(report.getRows().isEmpty());
    }

    @Test
    void exportsFacultyDirectoryAsPdf() {
        byte[] pdf = reportService.exportFacultyDirectory("pdf");

        assertNotNull(pdf);
        assertTrue(pdf.length > 4);
        assertEquals("%PDF", new String(pdf, 0, 4));
    }

    @Test
    void exportsFacultyDirectoryAsExcelWorkbookWithRightLogoHeader() throws Exception {
        byte[] excel = reportService.exportFacultyDirectory("xlsx");

        assertNotNull(excel);
        assertTrue(excel.length > 4);
        assertEquals("PK", new String(excel, 0, 2));
        try (var workbook = WorkbookFactory.create(new ByteArrayInputStream(excel))) {
            var sheet = workbook.getSheet("Report");
            assertTrue(sheet.getMergedRegions().stream().anyMatch(region ->
                    region.getFirstRow() == 0 && region.getFirstColumn() == 0 && region.getLastColumn() == 3),
                    "Faculty directory report details should occupy the left header area.");
            assertTrue(sheet.getMergedRegions().stream().anyMatch(region ->
                    region.getFirstRow() == 0 && region.getLastRow() == 4
                            && region.getFirstColumn() == 4 && region.getLastColumn() == 5),
                    "Faculty directory logo space should be merged vertically at the right.");
        }
    }


    @Test
    void attendanceReportPreviewIncludesSummaryAndSessionAuditSection() {
        AcademicYear year = AcademicYear.builder()
                .id(7L)
                .name("2026-2027")
                .startDate(LocalDate.of(2026, 6, 1))
                .endDate(LocalDate.of(2027, 3, 31))
                .active(true)
                .build();
        when(academicYearRepository.findById(7L)).thenReturn(Optional.of(year));
        when(enrollmentRepository.findByAcademicYear(year)).thenReturn(List.of());
        when(classSessionRepository.findBySessionDateBetweenAndStatus(
                LocalDate.of(2026, 6, 1), LocalDate.of(2027, 3, 31),
                com.zukunftai.evidyalaya.model.ClassSessionStatus.COMPLETED)).thenReturn(List.of());

        var report = reportService.getAttendanceReport(7L, null, null, null, null, "ALL");

        assertEquals("Attendance Report · Date: 01-06-2026 to 31-03-2027 · All grades and sections", report.getReportTitle());
        assertEquals("2026-2027", report.getAcademicYear());
        assertEquals(12, report.getColumns().size());
        assertTrue(report.getRows().isEmpty());
        assertEquals(13, report.getSummary().size());
        assertEquals("Overall Attendance Rate", report.getSummary().get(9).getLabel());
        assertEquals("Attendance Marking Completion", report.getSummary().get(10).getLabel());
        assertEquals("Completed Sessions", report.getSummary().get(0).getLabel());
        assertEquals("0", report.getSummary().get(0).getValue());
        assertEquals("Session-wise Attendance Audit", report.getSections().get(0).getTitle());
        assertEquals(14, report.getSections().get(0).getColumns().size());
        assertTrue(report.getSections().get(0).getRows().isEmpty());
    }


    @Test
    void attendanceReportCalculatesStudentAndSessionTotals() throws Exception {
        AcademicYear year = AcademicYear.builder()
                .id(7L).name("2026-2027")
                .startDate(LocalDate.of(2026, 6, 1))
                .endDate(LocalDate.of(2027, 3, 31)).active(true).build();
        when(academicYearRepository.findById(7L)).thenReturn(Optional.of(year));

        var grade = org.mockito.Mockito.mock(com.zukunftai.evidyalaya.database.Grade.class);
        var section = org.mockito.Mockito.mock(com.zukunftai.evidyalaya.database.Section.class);
        var subject = org.mockito.Mockito.mock(com.zukunftai.evidyalaya.database.Subject.class);
        var faculty = org.mockito.Mockito.mock(User.class);
        var studentPresent = org.mockito.Mockito.mock(User.class);
        var studentAbsent = org.mockito.Mockito.mock(User.class);
        var enrollmentPresent = org.mockito.Mockito.mock(com.zukunftai.evidyalaya.database.StudentEnrollment.class);
        var enrollmentAbsent = org.mockito.Mockito.mock(com.zukunftai.evidyalaya.database.StudentEnrollment.class);
        var timetable = org.mockito.Mockito.mock(com.zukunftai.evidyalaya.database.Timetable.class);
        var session = org.mockito.Mockito.mock(com.zukunftai.evidyalaya.database.ClassSession.class);
        var presentRecord = org.mockito.Mockito.mock(com.zukunftai.evidyalaya.database.Attendance.class);
        var absentRecord = org.mockito.Mockito.mock(com.zukunftai.evidyalaya.database.Attendance.class);

        when(grade.getId()).thenReturn(3L);
        when(grade.getName()).thenReturn("Grade 10");
        when(section.getId()).thenReturn(4L);
        when(section.getName()).thenReturn("A");
        when(studentPresent.getId()).thenReturn(10L);
        when(studentPresent.getFullName()).thenReturn("A Student");
        when(studentPresent.getEmail()).thenReturn("a@example.test");
        when(studentAbsent.getId()).thenReturn(11L);
        when(studentAbsent.getFullName()).thenReturn("B Student");
        when(studentAbsent.getEmail()).thenReturn("b@example.test");
        when(enrollmentPresent.getGrade()).thenReturn(grade);
        when(enrollmentPresent.getSection()).thenReturn(section);
        when(enrollmentPresent.getStudent()).thenReturn(studentPresent);
        when(enrollmentAbsent.getGrade()).thenReturn(grade);
        when(enrollmentAbsent.getSection()).thenReturn(section);
        when(enrollmentAbsent.getStudent()).thenReturn(studentAbsent);
        when(enrollmentRepository.findByAcademicYear(year)).thenReturn(List.of(enrollmentPresent, enrollmentAbsent));

        when(timetable.getAcademicYear()).thenReturn(year);
        when(timetable.getGrade()).thenReturn(grade);
        when(timetable.getSection()).thenReturn(section);
        when(timetable.getSubject()).thenReturn(subject);
        when(timetable.getFaculty()).thenReturn(faculty);
        when(timetable.getStatus()).thenReturn(com.zukunftai.evidyalaya.database.TimetableStatus.APPROVED);
        when(subject.getName()).thenReturn("Mathematics");
        when(faculty.getFullName()).thenReturn("Teacher");
        when(session.getId()).thenReturn(50L);
        when(session.getTimetable()).thenReturn(timetable);
        when(session.getSessionDate()).thenReturn(LocalDate.of(2026, 6, 2));
        when(classSessionRepository.findBySessionDateBetweenAndStatus(
                LocalDate.of(2026, 6, 1), LocalDate.of(2027, 3, 31),
                com.zukunftai.evidyalaya.model.ClassSessionStatus.COMPLETED)).thenReturn(List.of(session));

        when(presentRecord.getClassSession()).thenReturn(session);
        when(presentRecord.getStudent()).thenReturn(studentPresent);
        when(presentRecord.getStatus()).thenReturn(com.zukunftai.evidyalaya.model.AttendanceStatus.PRESENT);
        when(absentRecord.getClassSession()).thenReturn(session);
        when(absentRecord.getStudent()).thenReturn(studentAbsent);
        when(absentRecord.getStatus()).thenReturn(com.zukunftai.evidyalaya.model.AttendanceStatus.ABSENT);
        when(attendanceRepository.findByClassSessionIn(List.of(session))).thenReturn(List.of(presentRecord, absentRecord));

        var report = reportService.getAttendanceReport(7L, null, null, null, null, "ALL");

        assertEquals(2, report.getRows().size());
        assertEquals("1", report.getRows().get(0).get(4));
        assertEquals("1", report.getRows().get(0).get(5));
        assertEquals("100.00%", report.getRows().get(0).get(10));
        assertEquals("1", report.getRows().get(1).get(7));
        assertEquals("0.00%", report.getRows().get(1).get(10));
        assertEquals("Low Attendance", report.getRows().get(1).get(11));
        assertEquals("50.00%", report.getSummary().get(9).getValue());
        assertEquals("100.00%", report.getSummary().get(10).getValue());
        assertEquals("2026-06-02", report.getSections().get(0).getRows().get(0).get(0));
        assertEquals("Complete", report.getSections().get(0).getRows().get(0).get(13));
        assertEquals("Complete", report.getSections().get(0).getRows().get(0).get(13));

        var filtered = reportService.getAttendanceReport(7L, null, null, null, null, "PRESENT");
        assertEquals(1, filtered.getRows().size());
        assertEquals("A Student", filtered.getRows().get(0).get(0));
        assertEquals(1, filtered.getSections().get(0).getRows().size());

        byte[] pdf = reportService.exportAttendanceReport(7L, null, null, null, null, "ALL", "pdf");
        byte[] xlsx = reportService.exportAttendanceReport(7L, null, null, null, null, "ALL", "xlsx");
        assertEquals("%PDF", new String(pdf, 0, 4));
        assertEquals("PK", new String(xlsx, 0, 2));
        try (var workbook = WorkbookFactory.create(new ByteArrayInputStream(xlsx))) {
            var sheet = workbook.getSheet("Report");
            assertTrue(sheet.getMergedRegions().stream().anyMatch(region ->
                    region.getFirstRow() == 0 && region.getFirstColumn() == 0 && region.getLastColumn() == 9),
                    "Attendance report details should stop before the logo area within the main report width.");
            assertTrue(sheet.getMergedRegions().stream().anyMatch(region ->
                    region.getFirstRow() == 0 && region.getLastRow() == 4
                            && region.getFirstColumn() == 10 && region.getLastColumn() == 11),
                    "Attendance report logo space should be right aligned within the primary table header.");
        }
        try (var pdfDocument = Loader.loadPDF(pdf)) {
            assertEquals(1, pdfDocument.getNumberOfPages(),
                    "Small attendance audits should share the main report page instead of leaving a mostly empty second page.");
        }
    }

    @Test
    void attendanceReportRejectsReversedDateRange() {
        AcademicYear year = AcademicYear.builder()
                .id(7L)
                .name("2026-2027")
                .startDate(LocalDate.of(2026, 6, 1))
                .endDate(LocalDate.of(2027, 3, 31))
                .active(true)
                .build();
        when(academicYearRepository.findById(7L)).thenReturn(Optional.of(year));

        assertThrows(org.springframework.web.server.ResponseStatusException.class,
                () -> reportService.getAttendanceReport(7L, null, null,
                        LocalDate.of(2026, 8, 10), LocalDate.of(2026, 8, 1), "ALL"));
    }

    @Test
    void attendanceReportRejectsUnknownStatusFilter() {
        AcademicYear year = AcademicYear.builder()
                .id(7L)
                .name("2026-2027")
                .startDate(LocalDate.of(2026, 6, 1))
                .endDate(LocalDate.of(2027, 3, 31))
                .active(true)
                .build();
        when(academicYearRepository.findById(7L)).thenReturn(Optional.of(year));

        assertThrows(org.springframework.web.server.ResponseStatusException.class,
                () -> reportService.getAttendanceReport(7L, null, null, null, null, "SUSPENDED"));
    }

    @Test
    void rejectsUnsupportedExportFormat() {
        assertThrows(org.springframework.web.server.ResponseStatusException.class,
                () -> reportService.exportFacultyDirectory("docx"));
    }
}
