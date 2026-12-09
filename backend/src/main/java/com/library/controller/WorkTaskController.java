package com.library.controller;

import com.library.entity.Role;
import com.library.entity.User;
import com.library.entity.WorkTask;
import com.library.repository.UserRepository;
import com.library.repository.WorkTaskRepository;
import com.library.service.AuthService;
import com.library.service.PermissionService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;

@RestController
@RequestMapping("/api/tasks")
@RequiredArgsConstructor
public class WorkTaskController {

    private final WorkTaskRepository taskRepository;
    private final UserRepository userRepository;
    private final AuthService authService;
    private final PermissionService permissionService;

    @GetMapping
    @PreAuthorize("hasAnyAuthority('PERM_TASK_VIEW_ALL', 'PERM_TASK_VIEW_OWN')")
    public ResponseEntity<Map<String, Object>> listTasks() {
        User current = authService.getCurrentUser();
        boolean canViewAll = permissionService.hasPermission(current, "TASK_VIEW_ALL");

        List<WorkTask> list = canViewAll
                ? taskRepository.findAllByOrderByUpdatedAtDesc()
                : taskRepository.findByAssigneeIdOrderByUpdatedAtDesc(current.getId());

        // Return internal staff list for assignee dropdown when user can create/assign
        List<Map<String, Object>> assignees = List.of();
        if (permissionService.hasPermission(current, "TASK_CREATE_ASSIGN") || canViewAll) {
            assignees = userRepository.findAll().stream()
                    .filter(u -> u.getRole() != Role.ROLE_READER && u.isEnabled())
                    .map(u -> {
                        Map<String, Object> m = new LinkedHashMap<>();
                        m.put("id", u.getId());
                        m.put("fullName", u.getFullName());
                        m.put("email", u.getEmail());
                        m.put("role", u.getRole().name());
                        return m;
                    })
                    .toList();
        }

        return ResponseEntity.ok(Map.of(
                "tasks", list,
                "assignees", assignees,
                "scope", canViewAll ? "ALL" : "OWN"
        ));
    }

    @PostMapping
    @PreAuthorize("hasAuthority('PERM_TASK_CREATE_ASSIGN')")
    public ResponseEntity<WorkTask> createTask(@RequestBody Map<String, Object> body) {
        User creator = authService.getCurrentUser();
        String title = Objects.toString(body.get("title"), "").trim();
        if (title.isEmpty()) {
            throw new IllegalArgumentException("Vui lòng nhập tên công việc.");
        }

        Long assigneeId = body.get("assigneeId") != null && !body.get("assigneeId").toString().isBlank()
                ? Long.valueOf(body.get("assigneeId").toString())
                : creator.getId();
        User assignee = userRepository.findById(assigneeId).orElse(creator);

        LocalDate dueDate = LocalDate.now().plusDays(7);
        if (body.get("dueDate") != null && !body.get("dueDate").toString().isBlank()) {
            dueDate = LocalDate.parse(body.get("dueDate").toString());
        }

        WorkTask task = WorkTask.builder()
                .title(title)
                .description(Objects.toString(body.get("description"), ""))
                .category(Objects.toString(body.getOrDefault("category", "Kho sách"), "Kho sách"))
                .priority(Objects.toString(body.getOrDefault("priority", "MEDIUM"), "MEDIUM").toUpperCase())
                .status("TODO")
                .progress(0)
                .dueDate(dueDate)
                .assigneeId(assignee.getId())
                .assigneeName(assignee.getFullName())
                .assigneeRole(assignee.getRole().name())
                .createdById(creator.getId())
                .createdByName(creator.getFullName())
                .createdAt(LocalDateTime.now())
                .updatedAt(LocalDateTime.now())
                .build();

        return ResponseEntity.ok(taskRepository.save(task));
    }

    @PatchMapping("/{id}/progress")
    @PreAuthorize("hasAuthority('PERM_TASK_UPDATE_PROGRESS')")
    public ResponseEntity<WorkTask> updateProgress(
            @PathVariable Long id,
            @RequestBody Map<String, Object> body
    ) {
        User current = authService.getCurrentUser();
        WorkTask task = taskRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy công việc #" + id));

        boolean canViewAll = permissionService.hasPermission(current, "TASK_VIEW_ALL");
        if (!canViewAll && !Objects.equals(task.getAssigneeId(), current.getId())) {
            throw new AccessDeniedException("Bạn chỉ được cập nhật tiến độ công việc được giao cho mình!");
        }
        if ("DONE".equals(task.getStatus()) && !permissionService.hasPermission(current, "TASK_APPROVE_DONE")) {
            throw new AccessDeniedException("Công việc đã được duyệt hoàn thành, không thể tự chỉnh sửa.");
        }

        if (body.get("progress") != null) {
            int pct = Math.max(0, Math.min(100, Integer.parseInt(body.get("progress").toString())));
            task.setProgress(pct);
            if (pct == 100 && !"DONE".equals(task.getStatus())) {
                task.setStatus("REVIEW");
            } else if (pct > 0 && "TODO".equals(task.getStatus())) {
                task.setStatus("IN_PROGRESS");
            } else if (pct == 0) {
                task.setStatus("TODO");
            } else if (pct < 100 && "REVIEW".equals(task.getStatus())) {
                task.setStatus("IN_PROGRESS");
            }
        }

        if (body.get("status") != null) {
            String reqStatus = body.get("status").toString().toUpperCase();
            if (List.of("TODO", "IN_PROGRESS", "REVIEW").contains(reqStatus)) {
                task.setStatus(reqStatus);
                if ("REVIEW".equals(reqStatus)) task.setProgress(100);
            }
        }

        if (body.get("reviewerNote") != null) {
            task.setReviewerNote(body.get("reviewerNote").toString());
        }

        task.setUpdatedAt(LocalDateTime.now());
        return ResponseEntity.ok(taskRepository.save(task));
    }

    @PostMapping("/{id}/approve")
    @PreAuthorize("hasAuthority('PERM_TASK_APPROVE_DONE')")
    public ResponseEntity<WorkTask> approveTask(
            @PathVariable Long id,
            @RequestBody(required = false) Map<String, String> body
    ) {
        WorkTask task = taskRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy công việc #" + id));
        task.setStatus("DONE");
        task.setProgress(100);
        if (body != null && body.get("note") != null) {
            task.setReviewerNote(body.get("note"));
        }
        task.setUpdatedAt(LocalDateTime.now());
        return ResponseEntity.ok(taskRepository.save(task));
    }

    @PostMapping("/{id}/reject")
    @PreAuthorize("hasAuthority('PERM_TASK_APPROVE_DONE')")
    public ResponseEntity<WorkTask> rejectTask(
            @PathVariable Long id,
            @RequestBody(required = false) Map<String, String> body
    ) {
        WorkTask task = taskRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy công việc #" + id));
        task.setStatus("IN_PROGRESS");
        if (task.getProgress() != null && task.getProgress() >= 100) {
            task.setProgress(80);
        }
        if (body != null && body.get("note") != null) {
            task.setReviewerNote(body.get("note"));
        }
        task.setUpdatedAt(LocalDateTime.now());
        return ResponseEntity.ok(taskRepository.save(task));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('PERM_TASK_DELETE')")
    public ResponseEntity<Map<String, Object>> deleteTask(@PathVariable Long id) {
        if (!taskRepository.existsById(id)) {
            throw new IllegalArgumentException("Không tìm thấy công việc #" + id);
        }
        taskRepository.deleteById(id);
        return ResponseEntity.ok(Map.of("deleted", true, "id", id));
    }
}

