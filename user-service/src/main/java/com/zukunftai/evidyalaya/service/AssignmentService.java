package com.zukunftai.evidyalaya.service;

import com.zukunftai.evidyalaya.database.Assignment;
import com.zukunftai.evidyalaya.database.AssignmentSubmission;
import com.zukunftai.evidyalaya.model.AssignmentGradeRequest;
import com.zukunftai.evidyalaya.model.AssignmentRequest;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.nio.file.Path;

public interface AssignmentService {
    Assignment createDraft(AssignmentRequest request);
    Assignment createDraftForFaculty(Long facultyId, AssignmentRequest request);
    Assignment updateDraft(Long id, AssignmentRequest request);
    Assignment publish(Long id);
    Assignment publishForAdmin(Long id);
    void deleteAssignment(Long id);
    List<Assignment> getFacultyAssignments();
    List<Assignment> getStudentAssignments();
    List<Assignment> getAdminAssignments();
    AssignmentSubmission submit(Long assignmentId, String responseText, MultipartFile file);
    List<AssignmentSubmission> getStudentSubmissions();
    List<AssignmentSubmission> getSubmissionsForFaculty(Long assignmentId);
    AssignmentSubmission gradeSubmission(Long submissionId, AssignmentGradeRequest request);
    Assignment uploadAssignmentAttachment(Long assignmentId, MultipartFile file);
    Assignment uploadAssignmentAttachmentForAdmin(Long assignmentId, MultipartFile file);
    Assignment getAssignmentForAttachment(Long assignmentId);
    AssignmentSubmission getSubmissionForAttachment(Long submissionId);
    boolean isLate(AssignmentSubmission submission);
    Path resolveStoredAttachment(String storedPath);
}
