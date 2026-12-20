package com.zukunftai.evidyalaya.repository;

import com.zukunftai.evidyalaya.database.SubjectCreationRequest;
import com.zukunftai.evidyalaya.database.SubjectCreationRequestStatus;
import com.zukunftai.evidyalaya.database.User;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface SubjectCreationRequestRepository extends JpaRepository<SubjectCreationRequest, Long> {
    @EntityGraph(attributePaths = {"faculty", "academicYear", "reviewedBy", "subject", "assignments", "assignments.grade", "assignments.section"})
    List<SubjectCreationRequest> findByFacultyOrderByCreatedAtDesc(User faculty);

    @EntityGraph(attributePaths = {"faculty", "academicYear", "reviewedBy", "subject", "assignments", "assignments.grade", "assignments.section"})
    List<SubjectCreationRequest> findAllByOrderByCreatedAtDesc();

    @EntityGraph(attributePaths = {"faculty", "academicYear", "reviewedBy", "subject", "assignments", "assignments.grade", "assignments.section"})
    @Override
    @EntityGraph(attributePaths = {"faculty", "academicYear", "reviewedBy", "subject", "assignments", "assignments.grade", "assignments.section"})
    Optional<SubjectCreationRequest> findById(Long id);

    boolean existsByFacultyAndStatus(User faculty, SubjectCreationRequestStatus status);
}
