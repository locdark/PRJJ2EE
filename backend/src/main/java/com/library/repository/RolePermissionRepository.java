package com.library.repository;

import com.library.entity.Role;
import com.library.entity.RolePermission;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface RolePermissionRepository extends JpaRepository<RolePermission, Long> {
    List<RolePermission> findByRole(Role role);
    void deleteByRole(Role role);
}

