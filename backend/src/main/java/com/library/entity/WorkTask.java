package com.library.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "work_tasks", indexes = {
    @Index(name = "idx_task_assignee", columnList = "assignee_id"),
    @Index(name = "idx_task_status", columnList = "status")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class WorkTask {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 255)
    private String title;

    @Column(length = 2000)
    private String description;

    @Column(nullable = false, length = 80)
    @Builder.Default
    private String category = "Kho sách";

    @Column(nullable = false, length = 20)
    @Builder.Default
    private String priority = "MEDIUM"; // LOW, MEDIUM, HIGH, URGENT

    @Column(nullable = false, length = 20)
    @Builder.Default
    private String status = "TODO"; // TODO, IN_PROGRESS, REVIEW, DONE

    @Column(nullable = false)
    @Builder.Default
    private Integer progress = 0; // 0..100

    private LocalDate dueDate;

    @Column(name = "assignee_id")
    private Long assigneeId;

    @Column(name = "assignee_name", length = 150)
    private String assigneeName;

    @Column(name = "assignee_role", length = 40)
    private String assigneeRole;

    @Column(name = "created_by_id")
    private Long createdById;

    @Column(name = "created_by_name", length = 150)
    private String createdByName;

    @Column(name = "reviewer_note", length = 1000)
    private String reviewerNote;

    @Builder.Default
    private LocalDateTime createdAt = LocalDateTime.now();

    @Builder.Default
    private LocalDateTime updatedAt = LocalDateTime.now();
}

