package co.edu.unipamplona.villadent.modules.users.infrastructure.persistence;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.JoinTable;
import jakarta.persistence.ManyToMany;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.HashSet;
import java.util.Set;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

@Entity
@Table(name = "usuarios")
public class UserJpaEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "id_usuario")
    private Long id;

    @Column(name = "nombre", nullable = false)
    private String name;

    @Column(name = "correo", nullable = false, unique = true)
    private String email;

    @Column(name = "password_hash", nullable = false, updatable = false)
    private String passwordHash;

    @ManyToMany(fetch = FetchType.EAGER)
    @JoinTable(
            name = "usuario_roles",
            joinColumns = @JoinColumn(name = "id_usuario"),
            inverseJoinColumns = @JoinColumn(name = "id_rol"))
    private Set<RoleJpaEntity> roles = new HashSet<>();

    @Column(name = "id_clinica")
    private Long clinicId;

    @Column(name = "activo", nullable = false)
    private boolean active;

    /** Null while the account must still confirm its address. */
    @Column(name = "correo_verificado_en")
    private Instant emailVerifiedAt;

    /** True while a temporary password handed out by the platform must be changed. */
    @Column(name = "debe_cambiar_password", nullable = false, insertable = false, updatable = false)
    private boolean mustChangePassword;

    @Column(name = "version_sesion", nullable = false, insertable = false, updatable = false)
    private int sessionVersion;

    /**
     * Second factor (V23). Read only from Hibernate's point of view: the column is
     * written by {@code MfaJdbcAdapter} with its own conditional statements, so a use
     * case that saves the identity of an account can never overwrite the factor with a
     * stale copy of it.
     */
    @Column(name = "totp_secret_cifrado", insertable = false, updatable = false)
    private byte[] mfaSecretCiphertext;

    @Column(name = "totp_activado_en", insertable = false, updatable = false)
    private Instant mfaActivatedAt;

    @Column(name = "totp_ultimo_paso", insertable = false, updatable = false)
    private Long mfaLastStep;

    @Column(name = "ultimo_acceso_en", insertable = false, updatable = false)
    private Instant lastLoginAt;

    @CreationTimestamp
    @Column(name = "creado_en", nullable = false, updatable = false)
    private Instant createdAt;

    @UpdateTimestamp
    @Column(name = "actualizado_en", nullable = false)
    private Instant updatedAt;

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public void setName(String name) {
        this.name = name;
    }

    public void setEmail(String email) {
        this.email = email;
    }

    public void setPasswordHash(String passwordHash) {
        this.passwordHash = passwordHash;
    }

    public Set<RoleJpaEntity> getRoles() {
        return roles;
    }

    public void setRoles(Set<RoleJpaEntity> roles) {
        this.roles = roles;
    }

    public void setActive(boolean active) {
        this.active = active;
    }

    public String getName() {
        return name;
    }

    public String getEmail() {
        return email;
    }

    public String getPasswordHash() {
        return passwordHash;
    }

    public boolean isActive() {
        return active;
    }

    public Instant getEmailVerifiedAt() {
        return emailVerifiedAt;
    }

    public void setEmailVerifiedAt(Instant emailVerifiedAt) {
        this.emailVerifiedAt = emailVerifiedAt;
    }

    public boolean isMustChangePassword() {
        return mustChangePassword;
    }

    public int getSessionVersion() {
        return sessionVersion;
    }

    public byte[] getMfaSecretCiphertext() {
        return mfaSecretCiphertext;
    }

    public Instant getMfaActivatedAt() {
        return mfaActivatedAt;
    }

    public Long getMfaLastStep() {
        return mfaLastStep;
    }

    public Instant getLastLoginAt() {
        return lastLoginAt;
    }

    public void setLastLoginAt(Instant lastLoginAt) {
        this.lastLoginAt = lastLoginAt;
    }

    public Long getClinicId() {
        return clinicId;
    }

    public void setClinicId(Long clinicId) {
        this.clinicId = clinicId;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
