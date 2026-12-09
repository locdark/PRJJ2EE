package com.library.repository;

import com.library.entity.WorkTask;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface WorkTaskRepository extends JpaRepository<WorkTask, Long> {
    List<WorkTask> findAllByOrderByUpdatedAtDesc();
    List<WorkTask> findByAssigneeIdOrderByUpdatedAtDesc(Long assigneeId);
}

