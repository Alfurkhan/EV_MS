package com.zukunftai.evidyalaya.repository;

import com.zukunftai.evidyalaya.database.ActivityEvent;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ActivityEventRepository extends JpaRepository<ActivityEvent, Long> {
}
