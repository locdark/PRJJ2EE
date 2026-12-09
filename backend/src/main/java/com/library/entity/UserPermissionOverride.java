package com.library.entity;

import jakarta.persistence.*;
import lombok.*;

@Entity
@Table(
    name = "user_permission_overrides",
    indexes = {
        @Index(name = "idx_upo_user_id", columnList = "user_id")
    },
    uniqueConstraints = @UniqueConstraint(columnNames = {"user_id", "permission_code"})
)
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class UserPermissionOverride {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Column(name = "permission_code", nullable = false, length = 64)
    private String permissionCode;

    /**
     * "GRANT" = add permission on top of role defaults
     * "REVOKE" = remove permission inherited from role defaults
     */
    @Column(nullable = false, length = 16)
    private String effect;
}

