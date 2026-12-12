package com.library.controller;

import com.library.entity.User;
import com.library.repository.UserRepository;
import com.library.service.AuthService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.*;
import java.util.concurrent.TimeUnit;

@RestController
@RequestMapping("/api/profile")
@RequiredArgsConstructor
@Slf4j
public class ProfileController {

    private final AuthService authService;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    private static final Path AVATAR_DIR = Paths.get("/app/ebook_storage/avatars");
    private static final long MAX_AVATAR_BYTES = 5L * 1024L * 1024L; // 5MB

    private Map<String, Object> toProfileDto(User u) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", u.getId());
        m.put("email", u.getEmail());
        m.put("fullName", u.getFullName());
        m.put("phone", u.getPhone() != null ? u.getPhone() : "");
        m.put("address", u.getAddress() != null ? u.getAddress() : "");
        m.put("studentId", u.getStudentId() != null ? u.getStudentId() : "");
        m.put("avatar", u.getAvatar() != null ? u.getAvatar() : "");
        m.put("role", u.getRole() != null ? u.getRole().name() : "ROLE_READER");
        m.put("provider", u.getProvider() != null ? u.getProvider() : "LOCAL");
        m.put("createdAt", u.getCreatedAt() != null ? u.getCreatedAt().toString() : null);
        return m;
    }

    @GetMapping("/me")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Map<String, Object>> getMyProfile() {
        User current = authService.getCurrentUser();
        if (current == null) {
            return ResponseEntity.status(401).body(Map.of("error", "Vui lòng đăng nhập!"));
        }
        return ResponseEntity.ok(toProfileDto(current));
    }

    @PutMapping("/me")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Map<String, Object>> updateMyProfile(@RequestBody Map<String, String> body) {
        User current = authService.getCurrentUser();
        if (current == null) {
            return ResponseEntity.status(401).body(Map.of("error", "Vui lòng đăng nhập!"));
        }

        if (body.containsKey("fullName")) {
            String fullName = body.get("fullName") != null ? body.get("fullName").trim() : "";
            if (fullName.length() < 2) {
                throw new IllegalArgumentException("Họ và tên phải có ít nhất 2 ký tự.");
            }
            if (fullName.length() > 120) {
                throw new IllegalArgumentException("Họ và tên quá dài (tối đa 120 ký tự).");
            }
            current.setFullName(fullName);
        }
        if (body.containsKey("phone")) {
            String phone = body.get("phone") != null ? body.get("phone").trim() : "";
            if (!phone.isEmpty() && !phone.matches("^[0-9+\\-\\s().]{8,20}$")) {
                throw new IllegalArgumentException("Số điện thoại không hợp lệ (chỉ gồm chữ số, 8–20 ký tự).");
            }
            current.setPhone(phone);
        }
        if (body.containsKey("address")) {
            String address = body.get("address") != null ? body.get("address").trim() : "";
            if (address.length() > 255) {
                throw new IllegalArgumentException("Địa chỉ tối đa 255 ký tự.");
            }
            current.setAddress(address);
        }
        if (body.containsKey("studentId")) {
            String studentId = body.get("studentId") != null ? body.get("studentId").trim() : "";
            if (studentId.length() > 40) {
                throw new IllegalArgumentException("Mã sinh viên / thẻ bạn đọc tối đa 40 ký tự.");
            }
            current.setStudentId(studentId);
        }
        if (body.containsKey("avatar")) {
            String avatar = body.get("avatar") != null ? body.get("avatar").trim() : "";
            if (!avatar.isEmpty() && !(avatar.startsWith("http://") || avatar.startsWith("https://") || avatar.startsWith("/api/profile/avatar/"))) {
                throw new IllegalArgumentException("Đường dẫn ảnh đại diện không hợp lệ.");
            }
            current.setAvatar(avatar);
        }

        User saved = userRepository.save(current);
        return ResponseEntity.ok(toProfileDto(saved));
    }

    @PostMapping(value = "/avatar", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Map<String, Object>> uploadAvatar(@RequestParam("file") MultipartFile file) {
        User current = authService.getCurrentUser();
        if (current == null) {
            return ResponseEntity.status(401).body(Map.of("error", "Vui lòng đăng nhập!"));
        }
        if (file == null || file.isEmpty()) {
            throw new IllegalArgumentException("Vui lòng chọn tệp ảnh đại diện.");
        }
        if (file.getSize() > MAX_AVATAR_BYTES) {
            throw new IllegalArgumentException("Ảnh đại diện vượt quá giới hạn 5MB.");
        }

        String contentType = file.getContentType() != null ? file.getContentType().toLowerCase(Locale.ROOT) : "";
        String ext = switch (contentType) {
            case "image/png" -> ".png";
            case "image/webp" -> ".webp";
            case "image/gif" -> ".gif";
            case "image/jpeg", "image/jpg" -> ".jpg";
            default -> throw new IllegalArgumentException("Chỉ hỗ trợ ảnh định dạng JPG, PNG, WEBP hoặc GIF.");
        };

        try {
            Files.createDirectories(AVATAR_DIR);
            String filename = "u" + current.getId() + "_" + UUID.randomUUID().toString().substring(0, 10) + ext;
            Path target = AVATAR_DIR.resolve(filename).normalize();
            if (!target.startsWith(AVATAR_DIR)) {
                throw new IllegalArgumentException("Tên tệp không hợp lệ.");
            }
            Files.write(target, file.getBytes());

            String publicUrl = "/api/profile/avatar/" + filename;
            current.setAvatar(publicUrl);
            User saved = userRepository.save(current);

            Map<String, Object> res = new LinkedHashMap<>();
            res.put("avatar", publicUrl);
            res.put("user", toProfileDto(saved));
            return ResponseEntity.ok(res);
        } catch (IllegalArgumentException ex) {
            throw ex;
        } catch (Exception ex) {
            log.error("Failed to save avatar for user {}", current.getId(), ex);
            throw new RuntimeException("Không thể lưu ảnh đại diện: " + ex.getMessage());
        }
    }

    @GetMapping("/avatar/{filename}")
    public ResponseEntity<byte[]> serveAvatar(@PathVariable String filename) {
        if (filename == null || !filename.matches("^[a-zA-Z0-9._-]+$")) {
            return ResponseEntity.badRequest().build();
        }
        try {
            Path filePath = AVATAR_DIR.resolve(filename).normalize();
            if (!filePath.startsWith(AVATAR_DIR) || !Files.exists(filePath)) {
                return ResponseEntity.notFound().build();
            }
            byte[] bytes = Files.readAllBytes(filePath);
            String lower = filename.toLowerCase(Locale.ROOT);
            MediaType mediaType = MediaType.IMAGE_JPEG;
            if (lower.endsWith(".png")) mediaType = MediaType.IMAGE_PNG;
            else if (lower.endsWith(".gif")) mediaType = MediaType.IMAGE_GIF;
            else if (lower.endsWith(".webp")) mediaType = MediaType.parseMediaType("image/webp");

            return ResponseEntity.ok()
                    .contentType(mediaType)
                    .cacheControl(CacheControl.maxAge(1, TimeUnit.DAYS).cachePublic())
                    .header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"" + filename + "\"")
                    .body(bytes);
        } catch (Exception ex) {
            return ResponseEntity.notFound().build();
        }
    }

    @PutMapping("/password")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Map<String, Object>> changePassword(@RequestBody Map<String, String> body) {
        User current = authService.getCurrentUser();
        if (current == null) {
            return ResponseEntity.status(401).body(Map.of("error", "Vui lòng đăng nhập!"));
        }

        String currentPassword = body.getOrDefault("currentPassword", "");
        String newPassword = body.getOrDefault("newPassword", "");

        if (newPassword.length() < 6) {
            throw new IllegalArgumentException("Mật khẩu mới phải có ít nhất 6 ký tự.");
        }

        String provider = current.getProvider() != null ? current.getProvider().toUpperCase() : "LOCAL";
        if ("GOOGLE".equals(provider) || "FACEBOOK".equals(provider)) {
            throw new IllegalArgumentException("Tài khoản đăng nhập qua " + provider + " OAuth 2.0 không sử dụng mật khẩu nội bộ. Vui lòng quản lý mật khẩu trực tiếp tại tài khoản " + provider + " của bạn.");
        }

        if (currentPassword.isBlank() || current.getPassword() == null
                || !passwordEncoder.matches(currentPassword, current.getPassword())) {
            throw new IllegalArgumentException("Mật khẩu hiện tại không chính xác!");
        }

        current.setPassword(passwordEncoder.encode(newPassword));
        userRepository.save(current);

        return ResponseEntity.ok(Map.of(
                "success", true,
                "message", "Đổi mật khẩu thành công!"
        ));
    }
}
