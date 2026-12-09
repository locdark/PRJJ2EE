package com.library.controller;

import com.library.entity.Role;
import com.library.entity.User;
import com.library.repository.UserRepository;
import com.library.service.AuthService;
import lombok.RequiredArgsConstructor;
import org.springframework.graphql.data.method.annotation.Argument;
import org.springframework.graphql.data.method.annotation.MutationMapping;
import org.springframework.graphql.data.method.annotation.QueryMapping;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Controller;

import java.util.List;

@Controller
@RequiredArgsConstructor
public class UserGraphQLController {

    private final UserRepository userRepository;
    private final AuthService authService;

    @QueryMapping
    @PreAuthorize("hasAuthority('PERM_USER_RBAC')")
    public List<User> users() {
        return userRepository.findAll();
    }

    @QueryMapping
    public User currentUser() {
        return authService.getCurrentUser();
    }

    @MutationMapping
    @PreAuthorize("hasAuthority('PERM_USER_RBAC')")
    public User updateUserRole(@Argument Long userId, @Argument String role) {
        User current = authService.getCurrentUser();
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new RuntimeException("Người dùng không tồn tại"));

        Role newRole = Role.valueOf(role.toUpperCase());
        if (user.getRole() == Role.ROLE_ADMIN && newRole != Role.ROLE_ADMIN) {
            if (current != null && current.getId().equals(user.getId())) {
                throw new RuntimeException("Không thể tự hạ cấp tài khoản Admin đang đăng nhập!");
            }
            if (userRepository.countByRole(Role.ROLE_ADMIN) <= 1) {
                throw new RuntimeException("Hệ thống phải có ít nhất 1 tài khoản Quản trị viên!");
            }
        }

        user.setRole(newRole);
        return userRepository.save(user);
    }

    @MutationMapping
    @PreAuthorize("hasAuthority('PERM_USER_RBAC')")
    public User toggleUserStatus(@Argument Long userId) {
        User current = authService.getCurrentUser();
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new RuntimeException("Người dùng không tồn tại"));

        if (current != null && current.getId().equals(user.getId())) {
            throw new RuntimeException("Không thể tự khóa tài khoản đang đăng nhập!");
        }
        user.setEnabled(!user.isEnabled());
        return userRepository.save(user);
    }
}
