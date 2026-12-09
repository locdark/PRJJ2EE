package com.library.controller;

import com.library.entity.Role;
import com.library.entity.User;
import com.library.service.AuthService;
import com.library.service.PermissionService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.util.*;

@RestController
@RequestMapping("/api/rbac")
@RequiredArgsConstructor
public class RbacController {

    private final PermissionService permissionService;
    private final AuthService authService;
    private final PasswordEncoder passwordEncoder;

    @GetMapping("/me")
    public ResponseEntity<Map<String, Object>> getMyPermissions() {
        User current = authService.getCurrentUser();
        if (current == null) {
            return ResponseEntity.status(401).body(Map.of("error", "Chưa đăng nhập"));
        }
        Set<String> perms = permissionService.getEffectivePermissions(current);
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("userId", current.getId());
        res.put("email", current.getEmail());
        res.put("fullName", current.getFullName());
        res.put("role", current.getRole().name());
        res.put("enabled", current.isEnabled());
        res.put("permissions", new ArrayList<>(perms));
        res.put("canAccessAdmin", permissionService.canAccessAdminPortal(current));
        return ResponseEntity.ok(res);
    }

    @GetMapping("/matrix")
    @PreAuthorize("hasAuthority('PERM_USER_RBAC')")
    public ResponseEntity<Map<String, Object>> getMatrix() {
        return ResponseEntity.ok(permissionService.getMatrixDashboardData());
    }

    @PutMapping("/roles/{roleName}")
    @PreAuthorize("hasAuthority('PERM_USER_RBAC')")
    public ResponseEntity<Map<String, Object>> updateRolePermissions(
            @PathVariable String roleName,
            @RequestBody Map<String, Object> body
    ) {
        Role role = Role.valueOf(roleName.toUpperCase());
        @SuppressWarnings("unchecked")
        List<String> perms = (List<String>) body.getOrDefault("permissions", List.of());
        Set<String> saved = permissionService.updateRolePermissions(role, perms);
        return ResponseEntity.ok(Map.of(
                "role", role.name(),
                "permissions", new ArrayList<>(saved)
        ));
    }

    @PutMapping("/users/{userId}")
    @PreAuthorize("hasAuthority('PERM_USER_RBAC')")
    public ResponseEntity<Map<String, Object>> updateUserPermissions(
            @PathVariable Long userId,
            @RequestBody Map<String, Object> body
    ) {
        User acting = authService.getCurrentUser();
        Role optionalRole = null;
        if (body.get("role") != null && !body.get("role").toString().isBlank()) {
            optionalRole = Role.valueOf(body.get("role").toString().toUpperCase());
        }
        @SuppressWarnings("unchecked")
        List<String> grants = (List<String>) body.getOrDefault("grants", List.of());
        @SuppressWarnings("unchecked")
        List<String> revokes = (List<String>) body.getOrDefault("revokes", List.of());

        Map<String, Object> updated = permissionService.updateUserOverrides(
                userId,
                acting != null ? acting.getId() : null,
                optionalRole,
                grants,
                revokes
        );
        return ResponseEntity.ok(updated);
    }

    @DeleteMapping("/users/{userId}/overrides")
    @PreAuthorize("hasAuthority('PERM_USER_RBAC')")
    public ResponseEntity<Map<String, Object>> resetUserOverrides(@PathVariable Long userId) {
        return ResponseEntity.ok(permissionService.resetUserOverrides(userId));
    }

    @PostMapping("/staff")
    @PreAuthorize("hasAuthority('PERM_USER_RBAC')")
    public ResponseEntity<Map<String, Object>> createStaff(@RequestBody Map<String, String> body) {
        String fullName = body.get("fullName");
        String email = body.get("email");
        String password = body.get("password");
        String phone = body.get("phone");
        Role role = body.get("role") != null && !body.get("role").isBlank()
                ? Role.valueOf(body.get("role").toUpperCase())
                : Role.ROLE_COLLABORATOR;

        String safePass = (password != null && password.length() >= 6) ? password : "ctv123456";
        User created = permissionService.createStaffAccount(fullName, email, passwordEncoder.encode(safePass), role, phone);
        return ResponseEntity.ok(permissionService.buildStaffPayload(created));
    }
}

