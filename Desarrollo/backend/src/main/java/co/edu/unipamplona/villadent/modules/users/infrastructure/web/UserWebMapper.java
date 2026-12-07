package co.edu.unipamplona.villadent.modules.users.infrastructure.web;

import co.edu.unipamplona.villadent.modules.users.domain.model.Permission;
import co.edu.unipamplona.villadent.modules.users.domain.model.Role;
import co.edu.unipamplona.villadent.modules.users.domain.model.RolePermissions;
import co.edu.unipamplona.villadent.modules.users.domain.model.User;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.EnrollMfaUseCase.Enrollment;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.LoginUseCase.LoginCommand;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.LoginUseCase.LoginResult;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.RegisterUserUseCase.RegisterUserCommand;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.UserSummary;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.VerifyEmailUseCase.VerifiedEmail;
import co.edu.unipamplona.villadent.shared.config.CentralMapperConfig;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;

@Mapper(config = CentralMapperConfig.class)
public interface UserWebMapper {

    default LoginCommand toCommand(LoginRequest request) {
        return new LoginCommand(request.email(), request.password());
    }

    RegisterUserCommand toCommand(RegisterUserRequest request);

    /**
     * Either step of the login answers the same record. A challenge carries no token,
     * no user and no lifetime, so {@link LoginResponse} leaves those fields out of the
     * body and the staff screen only reads {@code mfaRequired}.
     */
    default LoginResponse toLoginResponse(LoginResult result) {
        if (result.isChallenge()) {
            return new LoginResponse(null, null, 0, null, true, result.challenge());
        }
        return new LoginResponse(
                result.token(), "Bearer", result.expiresInSeconds(),
                toUserResponse(result.user()), false, null);
    }

    EnrollMfaResponse toEnrollMfaResponse(Enrollment enrollment);

    @Mapping(target = "permissions", expression = "java(permissionCodes(summary.roles()))")
    UserResponse toUserResponse(UserSummary summary);

    @Mapping(target = "verified", constant = "true")
    VerifyEmailResponse toVerifyEmailResponse(VerifiedEmail result);

    @Mapping(target = "id", expression = "java(user.id())")
    @Mapping(target = "name", expression = "java(user.name())")
    @Mapping(target = "email", expression = "java(user.email())")
    @Mapping(target = "roles", expression = "java(user.roles())")
    @Mapping(target = "permissions", expression = "java(permissionCodes(user.roles()))")
    @Mapping(target = "active", expression = "java(user.isActive())")
    UserResponse toUserResponse(User user);

    default java.util.List<String> permissionCodes(java.util.Set<Role> roles) {
        return RolePermissions.permissionsFor(roles).stream()
                .map(Permission::code)
                .sorted()
                .toList();
    }
}
