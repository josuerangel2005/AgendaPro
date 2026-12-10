package co.edu.unipamplona.villadent.modules.users.infrastructure.persistence;

import co.edu.unipamplona.villadent.modules.users.domain.model.Role;
import co.edu.unipamplona.villadent.modules.users.domain.model.User;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.UserRepository;
import co.edu.unipamplona.villadent.shared.tenancy.TenantContext;
import java.time.Instant;
import java.util.EnumSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

@Repository
public class UserPersistenceAdapter implements UserRepository {

    private final UserJpaRepository users;
    private final RoleJpaRepository roles;
    private final UserPersistenceMapper mapper;
    private final PlatformUserJdbcAdapter platformUsers;

    public UserPersistenceAdapter(
            UserJpaRepository users,
            RoleJpaRepository roles,
            UserPersistenceMapper mapper,
            PlatformUserJdbcAdapter platformUsers) {
        this.users = users;
        this.roles = roles;
        this.mapper = mapper;
        this.platformUsers = platformUsers;
    }

    @Override
    public Optional<User> findByEmail(String email) {
        // Platform login only: a clinic email never resolves outside its clinic (AD4).
        // Platform rows bypass row level security, so the lookup uses the platform pool.
        return platformUsers.findByEmail(email);
    }

    @Override
    public Optional<User> findByClinicAndEmail(Long clinicId, String email) {
        return users.findByClinicIdAndEmailIgnoreCase(clinicId, email).map(this::toDomain);
    }

    @Override
    public boolean existsByClinicAndEmail(String email) {
        Long clinicId = scopedClinicId();
        return clinicId != null
                && users.findByClinicIdAndEmailIgnoreCase(clinicId, email).isPresent();
    }

    @Override
    public Optional<User> findById(Long id) {
        Long clinicId = scopedClinicId();
        return clinicId == null
                ? Optional.empty()
                : users.findByIdAndClinicId(id, clinicId).map(this::toDomain);
    }

    /**
     * The clinic is an argument, not the clinic of the request: a reset link names the
     * clinic of its account. The context is switched around the query so the pool tags the
     * connection with that clinic and row level security can see the row.
     */
    @Override
    public Optional<User> findByIdInClinic(Long clinicId, Long userId) {
        return TenantContext.callWith(clinicId,
                () -> users.findByIdAndClinicId(userId, clinicId).map(this::toDomain));
    }

    /** Same rule as the explicit finder: the save runs under the clinic of the account. */
    @Override
    public User saveInClinic(Long clinicId, User user) {
        return TenantContext.callWith(clinicId, () -> save(user));
    }

    /**
     * The clinic comes as an argument instead of from the request because the second
     * step of the login knows it from the signed challenge. A null clinic is a platform
     * account, which the clinic pool cannot see.
     */
    @Override
    public Optional<User> findByClinicAndId(Long clinicId, Long id) {
        if (clinicId == null) {
            return platformUsers.findById(id);
        }
        return users.findByIdAndClinicId(id, clinicId).map(this::toDomain);
    }

    @Override
    public Optional<User> findPendingAssistant(Long clinicId) {
        return users.findFirstByClinicIdAndRoles_IdAndEmailVerifiedAtIsNullOrderByIdAsc(
                        clinicId, roleId(Role.AUXILIAR))
                .map(this::toDomain);
    }

    @Override
    public boolean existsAssistant(Long clinicId) {
        return users.existsByClinicIdAndRoles_Id(clinicId, roleId(Role.AUXILIAR));
    }

    @Override
    public List<User> findAll() {        Long clinicId = scopedClinicId();
        return clinicId == null
                ? List.of()
                : users.findAllByClinicId(clinicId).stream().map(this::toDomain).toList();
    }

    /**
     * The clinic that scopes user queries. It always comes from {@link TenantContext};
     * empty means fail closed, and background work selects its clinic explicitly.
     */
    private Long scopedClinicId() {
        return TenantContext.currentClinicId().orElse(null);
    }

    @Override
    public boolean existsActiveByRole(Role role) {
        if (role == Role.PLATAFORMA) {
            return platformUsers.existsActiveByRole(role);
        }
        return users.existsByRoles_IdAndActiveTrue(roleId(role));
    }

    @Override
    public boolean existsOtherActiveAdmin(Long userId) {
        Long clinicId = TenantContext.currentClinicId()
                .orElseThrow(() -> new IllegalStateException(
                        "La regla del último administrador requiere una clínica."));
        return users.existsByClinicIdAndRoles_IdAndActiveTrueAndIdNot(
                clinicId, roleId(Role.ADMIN), userId);
    }

    @Override
    @Transactional
    public User changeRoles(Long userId, Set<Role> newRoles) {
        User current = findById(userId)
                .orElseThrow(() -> new IllegalStateException("User not found: " + userId));
        save(current.withRoles(newRoles));
        users.bumpSessionVersion(userId);
        return findById(userId)
                .orElseThrow(() -> new IllegalStateException("User not found: " + userId));
    }

    @Override
    public void recordSuccessfulLogin(Long clinicId, Long userId, Instant at) {
        if (clinicId == null) {
            platformUsers.recordSuccessfulLogin(userId, at);
        } else {
            users.recordLastLogin(userId, at);
        }
    }

    @Override
    public User save(User user) {
        Long clinicId = effectiveClinicId(user);
        if (clinicId == null) {
            // Platform staff belong to no clinic, so the clinic pool cannot see them.
            return platformUsers.save(user);
        }
        UserJpaEntity entity = user.id() == null
                ? new UserJpaEntity()
                : users.findById(user.id()).orElseGet(UserJpaEntity::new);
        mapper.updateEntity(user, roleEntities(user.roles()), entity);
        entity.setClinicId(clinicId);
        return toDomain(users.save(entity));
    }

    private User toDomain(UserJpaEntity entity) {
        Set<Role> userRoles = EnumSet.noneOf(Role.class);
        entity.getRoles().forEach(role -> userRoles.add(Role.valueOf(role.getName())));
        if (userRoles.isEmpty()) {
            throw new IllegalStateException("Role not found for user " + entity.getId());
        }
        return mapper.toDomain(entity, userRoles);
    }

    /**
     * Platform staff have no clinic. Every other user belongs to the request
     * clinic, or to the default clinic for non-request work (seeders, scheduler).
     */
    private Long effectiveClinicId(User user) {
        if (user.clinicId() != null) {
            return user.clinicId();
        }
        if (user.hasRole(Role.PLATAFORMA)) {
            return null;
        }
        return scopedClinicId();
    }

    private Long roleId(Role role) {
        return roles.findByName(role.name())
                .orElseThrow(() -> new IllegalStateException("Role not found: " + role.name()))
                .getId();
    }

    private Set<RoleJpaEntity> roleEntities(Set<Role> userRoles) {
        Set<RoleJpaEntity> entities = new java.util.HashSet<>();
        for (Role role : userRoles) {
            entities.add(roles.findByName(role.name())
                    .orElseThrow(() -> new IllegalStateException("Role not found: " + role.name())));
        }
        return entities;
    }
}
