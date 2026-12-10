package com.zukunftai.evidyalaya.repository;

import com.zukunftai.evidyalaya.database.SyllabusTopic;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface SyllabusTopicRepository extends JpaRepository<SyllabusTopic, Long> {
    List<SyllabusTopic> findBySyllabusIdOrderByPositionAsc(Long syllabusId);
    Optional<SyllabusTopic> findByIdAndSyllabusFacultyId(Long id, Long facultyId);
    void deleteBySyllabusId(Long syllabusId);
    long countBySyllabusIdAndNodeTypeNot(Long syllabusId, String nodeType);
    long countBySyllabusIdAndNodeTypeNotAndCompletedTrue(Long syllabusId, String nodeType);
}
