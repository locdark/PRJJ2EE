package com.library.service;

import com.library.entity.Role;
import com.library.entity.RolePermission;
import com.library.entity.User;
import com.library.entity.UserPermissionOverride;
import com.library.repository.RolePermissionRepository;
import com.library.repository.UserPermissionOverrideRepository;
import com.library.repository.UserRepository;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class PermissionService {

    private final RolePermissionRepository rolePermissionRepository;
    private final UserPermissionOverrideRepository overrideRepository;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    // In-memory cache of role default permissions for O(1) lookup on every request
    private final Map<Role, Set<String>> roleCache = new ConcurrentHashMap<>();

    public static final List<Map<String, Object>> PERMISSION_CATALOG = List.of(
        Map.of(
            "module", "Quản Lý Công Việc & Tiến Độ",
            "tag", "TASK",
            "items", List.of(
                Map.of("code", "TASK_VIEW_OWN", "label", "Xem công việc được giao cho mình"),
                Map.of("code", "TASK_VIEW_ALL", "label", "Xem toàn bộ công việc của cả nhóm"),
                Map.of("code", "TASK_CREATE_ASSIGN", "label", "Tạo việc mới & phân công nhân sự/CTV"),
                Map.of("code", "TASK_UPDATE_PROGRESS", "label", "Cập nhật % tiến độ & gửi duyệt hoàn thành"),
                Map.of("code", "TASK_APPROVE_DONE", "label", "Duyệt hoàn thành / trả lại yêu cầu sửa"),
                Map.of("code", "TASK_DELETE", "label", "Xóa đầu việc khỏi hệ thống")
            )
        ),
        Map.of(
            "module", "Quản Lý Kho Sách & Mượn Trả",
            "tag", "STORE",
            "items", List.of(
                Map.of("code", "OVERVIEW_VIEW", "label", "Xem thống kê tổng quan & doanh thu"),
                Map.of("code", "BOOK_EDIT", "label", "Thêm mới & chỉnh sửa thông tin sách"),
                Map.of("code", "BOOK_DELETE", "label", "Xóa đầu sách khỏi kho"),
                Map.of("code", "BORROW_VIEW", "label", "Xem danh sách phiếu mượn trả"),
                Map.of("code", "BORROW_APPROVE", "label", "Duyệt phiếu mượn & xác nhận trả sách"),
                Map.of("code", "POPUP_MANAGE", "label", "Quản lý Popup & phát sóng bản tin")
            )
        ),
        Map.of(
            "module", "Tài Chính, Nhân Sự & Hệ Thống (Nhạy cảm)",
            "tag", "CORE",
            "items", List.of(
                Map.of("code", "PAYMENT_VIEW", "label", "Xem lịch sử thanh toán SePay & VNPay"),
                Map.of("code", "SERVER_VIEW", "label", "Giám sát máy chủ VPS (CPU/RAM/NVMe)"),
                Map.of("code", "USER_RBAC", "label", "Quản lý tài khoản & Ma trận phân quyền"),
                Map.of("code", "SYSTEM_SETTINGS", "label", "Cấu hình SePay Key, AI, OAuth, DB, CDN")
            )
        )
    );

    public static final Set<String> ALL_CODES = Set.of(
        "TASK_VIEW_OWN", "TASK_VIEW_ALL", "TASK_CREATE_ASSIGN", "TASK_UPDATE_PROGRESS", "TASK_APPROVE_DONE", "TASK_DELETE",
        "OVERVIEW_VIEW", "BOOK_EDIT", "BOOK_DELETE", "BORROW_VIEW", "BORROW_APPROVE", "POPUP_MANAGE",
        "PAYMENT_VIEW", "SERVER_VIEW", "USER_RBAC", "SYSTEM_SETTINGS"
    );

    private static final Map<Role, Set<String>> DEFAULT_ROLE_SEED = Map.of(
        Role.ROLE_ADMIN, ALL_CODES,
        Role.ROLE_LIBRARIAN, Set.of(
            "TASK_VIEW_OWN", "TASK_VIEW_ALL", "TASK_CREATE_ASSIGN", "TASK_UPDATE_PROGRESS", "TASK_APPROVE_DONE",
            "OVERVIEW_VIEW", "BOOK_EDIT", "BOOK_DELETE", "BORROW_VIEW", "BORROW_APPROVE", "POPUP_MANAGE", "PAYMENT_VIEW"
        ),
        Role.ROLE_COLLABORATOR, Set.of(
            "TASK_VIEW_OWN", "TASK_UPDATE_PROGRESS",
            "BOOK_EDIT", "BORROW_VIEW", "POPUP_MANAGE"
        ),
        Role.ROLE_READER, Set.of()
    );

    @PostConstruct
    @Transactional
    public void initDefaultsAndCache() {
        if (rolePermissionRepository.count() == 0) {
            List<RolePermission> initial = new ArrayList<>();
            DEFAULT_ROLE_SEED.forEach((role, codes) -> {
                for (String code : codes) {
                    initial.add(RolePermission.builder().role(role).permissionCode(code).build());
                }
            });
            rolePermissionRepository.saveAll(initial);
            log.info("Seeded {} default role_permissions entries.", initial.size());
        }
        reloadCache();
    }

    public synchronized void reloadCache() {
        Map<Role, Set<String>> fresh = new EnumMap<>(Role.class);
        for (Role r : Role.values()) {
            fresh.put(r, new LinkedHashSet<>());
        }
        for (RolePermission rp : rolePermissionRepository.findAll()) {
            if (rp.getRole() != null && ALL_CODES.contains(rp.getPermissionCode())) {
                fresh.get(rp.getRole()).add(rp.getPermissionCode());
            }
        }
        // Admin always retains every permission (self-lockout protection)
        fresh.put(Role.ROLE_ADMIN, new LinkedHashSet<>(ALL_CODES));
        roleCache.clear();
        roleCache.putAll(fresh);
    }

    public Set<String> getRolePermissions(Role role) {
        if (role == Role.ROLE_ADMIN) {
            return new LinkedHashSet<>(ALL_CODES);
        }
        if (roleCache.isEmpty()) {
            reloadCache();
        }
        return new LinkedHashSet<>(roleCache.getOrDefault(role, Set.of()));
    }

    @Transactional(readOnly = true)
    public Set<String> getEffectivePermissions(User user) {
        if (user == null || user.getRole() == null) {
            return Set.of();
        }
        if (user.getRole() == Role.ROLE_ADMIN) {
            return new LinkedHashSet<>(ALL_CODES);
        }
        Set<String> effective = getRolePermissions(user.getRole());
        List<UserPermissionOverride> overrides = overrideRepository.findByUserId(user.getId());
        for (UserPermissionOverride ov : overrides) {
            if (!ALL_CODES.contains(ov.getPermissionCode())) continue;
            if ("GRANT".equalsIgnoreCase(ov.getEffect())) {
                effective.add(ov.getPermissionCode());
            } else if ("REVOKE".equalsIgnoreCase(ov.getEffect())) {
                effective.remove(ov.getPermissionCode());
            }
        }
        return effective;
    }

    public boolean hasPermission(User user, String code) {
        return getEffectivePermissions(user).contains(code);
    }

    public boolean canAccessAdminPortal(User user) {
        if (user == null) return false;
        if (user.getRole() == Role.ROLE_ADMIN || user.getRole() == Role.ROLE_LIBRARIAN || user.getRole() == Role.ROLE_COLLABORATOR) {
            return true;
        }
        return !getEffectivePermissions(user).isEmpty();
    }

    @Transactional
    public Set<String> updateRolePermissions(Role role, Collection<String> codes) {
        if (role == Role.ROLE_ADMIN) {
            throw new IllegalArgumentException("Không thể thay đổi quyền cố định của Quản trị viên (ROLE_ADMIN).");
        }
        Set<String> validCodes = codes == null ? Set.of() : codes.stream()
                .filter(ALL_CODES::contains)
                .collect(Collectors.toCollection(LinkedHashSet::new));

        rolePermissionRepository.deleteByRole(role);
        rolePermissionRepository.flush();
        List<RolePermission> toSave = validCodes.stream()
                .map(c -> RolePermission.builder().role(role).permissionCode(c).build())
                .toList();
        rolePermissionRepository.saveAll(toSave);
        reloadCache();
        return getRolePermissions(role);
    }

    @Transactional
    public Map<String, Object> updateUserOverrides(Long userId, Long actingUserId, Role optionalNewRole, Collection<String> grants, Collection<String> revokes) {
        User target = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("Tài khoản không tồn tại"));

        if (target.getRole() == Role.ROLE_ADMIN && optionalNewRole != null && optionalNewRole != Role.ROLE_ADMIN) {
            if (target.getId().equals(actingUserId)) {
                throw new IllegalArgumentException("Không thể tự hạ cấp tài khoản Admin đang đăng nhập!");
            }
            long adminCount = userRepository.countByRole(Role.ROLE_ADMIN);
            if (adminCount <= 1) {
                throw new IllegalArgumentException("Hệ thống phải có ít nhất 1 Quản trị viên (Admin)!");
            }
        }

        if (optionalNewRole != null && optionalNewRole != target.getRole()) {
            target.setRole(optionalNewRole);
            userRepository.save(target);
        }

        overrideRepository.deleteByUserId(userId);
        overrideRepository.flush();

        if (target.getRole() != Role.ROLE_ADMIN) {
            Set<String> roleBase = getRolePermissions(target.getRole());
            List<UserPermissionOverride> rows = new ArrayList<>();

            if (grants != null) {
                for (String code : grants) {
                    if (ALL_CODES.contains(code) && !roleBase.contains(code)) {
                        rows.add(UserPermissionOverride.builder()
                                .userId(userId)
                                .permissionCode(code)
                                .effect("GRANT")
                                .build());
                    }
                }
            }
            if (revokes != null) {
                for (String code : revokes) {
                    if (ALL_CODES.contains(code) && roleBase.contains(code)) {
                        rows.add(UserPermissionOverride.builder()
                                .userId(userId)
                                .permissionCode(code)
                                .effect("REVOKE")
                                .build());
                    }
                }
            }
            if (!rows.isEmpty()) {
                overrideRepository.saveAll(rows);
            }
        }

        return buildStaffPayload(target);
    }

    @Transactional
    public Map<String, Object> resetUserOverrides(Long userId) {
        User target = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("Tài khoản không tồn tại"));
        overrideRepository.deleteByUserId(userId);
        return buildStaffPayload(target);
    }

    @Transactional
    public User createStaffAccount(String fullName, String email, String rawPassword, Role role, String phone) {
        if (email == null || email.isBlank()) {
            throw new IllegalArgumentException("Vui lòng nhập email đăng nhập.");
        }
        if (userRepository.findByEmail(email.trim().toLowerCase()).isPresent()) {
            throw new IllegalArgumentException("Email này đã tồn tại trong hệ thống!");
        }
        Role safeRole = role != null ? role : Role.ROLE_COLLABORATOR;
        String safePass = (rawPassword != null && rawPassword.length() >= 6) ? rawPassword : "ctv123456";

        User staff = User.builder()
                .fullName(fullName != null && !fullName.isBlank() ? fullName.trim() : "Cộng tác viên mới")
                .email(email.trim().toLowerCase())
                .password(passwordEncoder.encode(safePass))
                .phone(phone != null ? phone.trim() : "")
                .role(safeRole)
                .provider("LOCAL")
                .enabled(true)
                .build();
        return userRepository.save(staff);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getMatrixDashboardData() {
        Map<String, List<String>> roleMap = new LinkedHashMap<>();
        for (Role r : List.of(Role.ROLE_ADMIN, Role.ROLE_LIBRARIAN, Role.ROLE_COLLABORATOR, Role.ROLE_READER)) {
            roleMap.put(r.name(), new ArrayList<>(getRolePermissions(r)));
        }

        // Only internal staff accounts (filter out regular readers so matrix stays fast & clean)
        List<User> allUsers = userRepository.findAll();
        List<Map<String, Object>> staffList = allUsers.stream()
                .filter(u -> u.getRole() != Role.ROLE_READER || !overrideRepository.findByUserId(u.getId()).isEmpty())
                .sorted(Comparator.comparingInt(u -> roleRank(u.getRole())))
                .map(this::buildStaffPayload)
                .toList();

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("catalog", PERMISSION_CATALOG);
        res.put("rolePermissions", roleMap);
        res.put("staff", staffList);
        return res;
    }

    public Map<String, Object> buildStaffPayload(User u) {
        List<UserPermissionOverride> ovs = overrideRepository.findByUserId(u.getId());
        List<String> grants = ovs.stream()
                .filter(o -> "GRANT".equalsIgnoreCase(o.getEffect()))
                .map(UserPermissionOverride::getPermissionCode)
                .toList();
        List<String> revokes = ovs.stream()
                .filter(o -> "REVOKE".equalsIgnoreCase(o.getEffect()))
                .map(UserPermissionOverride::getPermissionCode)
                .toList();

        Map<String, Object> map = new LinkedHashMap<>();
        map.put("id", u.getId());
        map.put("fullName", u.getFullName());
        map.put("email", u.getEmail());
        map.put("role", u.getRole().name());
        map.put("enabled", u.isEnabled());
        map.put("avatar", u.getAvatar());
        map.put("grants", grants);
        map.put("revokes", revokes);
        map.put("effectivePermissions", new ArrayList<>(getEffectivePermissions(u)));
        return map;
    }

    private int roleRank(Role role) {
        if (role == Role.ROLE_ADMIN) return 1;
        if (role == Role.ROLE_LIBRARIAN) return 2;
        if (role == Role.ROLE_COLLABORATOR) return 3;
        return 4;
    }
}

