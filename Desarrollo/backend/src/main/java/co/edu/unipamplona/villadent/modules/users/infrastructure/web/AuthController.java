package co.edu.unipamplona.villadent.modules.users.infrastructure.web;

import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.ActivateMfaUseCase;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.ChangePasswordUseCase;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.ConfirmPasswordChangeCodeUseCase;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.DeactivateMfaUseCase;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.EnrollMfaUseCase;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.LoginUseCase;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.LoginUseCase.LoginCommand;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.RequestPasswordChangeCodeUseCase;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.RequestPasswordResetUseCase;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.ResetPasswordUseCase;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.VerifyEmailUseCase;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.VerifyMfaLoginUseCase;
import co.edu.unipamplona.villadent.shared.security.CurrentUser;
import co.edu.unipamplona.villadent.shared.tenancy.TenantContext;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {

    private final LoginUseCase loginUseCase;
    private final VerifyEmailUseCase verifyEmailUseCase;
    private final VerifyMfaLoginUseCase verifyMfaLoginUseCase;
    private final EnrollMfaUseCase enrollMfaUseCase;
    private final ActivateMfaUseCase activateMfaUseCase;
    private final DeactivateMfaUseCase deactivateMfaUseCase;
    private final RequestPasswordResetUseCase requestPasswordResetUseCase;
    private final ResetPasswordUseCase resetPasswordUseCase;
    private final ChangePasswordUseCase changePasswordUseCase;
    private final RequestPasswordChangeCodeUseCase requestPasswordChangeCodeUseCase;
    private final ConfirmPasswordChangeCodeUseCase confirmPasswordChangeCodeUseCase;
    private final UserWebMapper mapper;
    private final CurrentUser currentUser;

    public AuthController(
            LoginUseCase loginUseCase,
            VerifyEmailUseCase verifyEmailUseCase,
            VerifyMfaLoginUseCase verifyMfaLoginUseCase,
            EnrollMfaUseCase enrollMfaUseCase,
            ActivateMfaUseCase activateMfaUseCase,
            DeactivateMfaUseCase deactivateMfaUseCase,
            RequestPasswordResetUseCase requestPasswordResetUseCase,
            ResetPasswordUseCase resetPasswordUseCase,
            ChangePasswordUseCase changePasswordUseCase,
            RequestPasswordChangeCodeUseCase requestPasswordChangeCodeUseCase,
            ConfirmPasswordChangeCodeUseCase confirmPasswordChangeCodeUseCase,
            UserWebMapper mapper,
            CurrentUser currentUser) {
        this.loginUseCase = loginUseCase;
        this.verifyEmailUseCase = verifyEmailUseCase;
        this.verifyMfaLoginUseCase = verifyMfaLoginUseCase;
        this.enrollMfaUseCase = enrollMfaUseCase;
        this.activateMfaUseCase = activateMfaUseCase;
        this.deactivateMfaUseCase = deactivateMfaUseCase;
        this.requestPasswordResetUseCase = requestPasswordResetUseCase;
        this.resetPasswordUseCase = resetPasswordUseCase;
        this.changePasswordUseCase = changePasswordUseCase;
        this.requestPasswordChangeCodeUseCase = requestPasswordChangeCodeUseCase;
        this.confirmPasswordChangeCodeUseCase = confirmPasswordChangeCodeUseCase;
        this.mapper = mapper;
        this.currentUser = currentUser;
    }

    /**
     * First step. With an active second factor (or a mandatory one) it answers the
     * challenge and no session; otherwise it answers the token of always.
     */
    @PostMapping("/login")
    public LoginResponse login(@Valid @RequestBody LoginRequest request) {
        LoginCommand command = mapper.toCommand(request);
        LoginCommand scoped = new LoginCommand(
                command.email(),
                command.password(),
                TenantContext.currentClinicId().orElse(null),
                TenantContext.loginFallbackClinicId().orElse(null));
        return mapper.toLoginResponse(loginUseCase.login(scoped));
    }

    /**
     * Second step: the challenge plus a code of the authenticator app or one of the ten
     * recovery codes. It is public because the challenge is the only credential of the
     * call; the challenge itself dies here.
     */
    @PostMapping("/login/mfa")
    public LoginResponse loginWithMfa(@Valid @RequestBody MfaLoginRequest request) {
        return mapper.toLoginResponse(
                verifyMfaLoginUseCase.verify(request.challenge(), request.code()));
    }

    /**
     * Configures the own factor for the signed-in account, any role of the staff. It
     * does not activate it: the next call proves that the secret reached the app. The
     * ten recovery codes are in this answer and nowhere else.
     */
    @PostMapping("/mfa/enroll")
    public EnrollMfaResponse enrollMfa() {
        return mapper.toEnrollMfaResponse(
                enrollMfaUseCase.enroll(currentUser.clinicId(), (long) currentUser.userId()));
    }

    /** Activates the factor only with a valid code of the app: {@code 400} otherwise. */
    @PostMapping("/mfa/activate")
    public MfaStatusResponse activateMfa(@Valid @RequestBody MfaCodeRequest request) {
        activateMfaUseCase.activate(currentUser.clinicId(), (long) currentUser.userId(), request.code());
        return MfaStatusResponse.activated();
    }

    /**
     * Removes the own factor. It asks for a code — of the app or a recovery code — so a
     * borrowed session alone cannot strip the factor of its owner.
     */
    @DeleteMapping("/mfa")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deactivateMfa(@Valid @RequestBody MfaCodeRequest request) {
        deactivateMfaUseCase.deactivate(
                currentUser.clinicId(), (long) currentUser.userId(), request.code());
    }

    /**
     * Public: the confirmation link of a new account arrives by mail, so the person that
     * opens it has no session yet. The token is the only credential of this call.
     */
    @PostMapping("/verify-email")
    public VerifyEmailResponse verifyEmail(@Valid @RequestBody VerifyEmailRequest request) {
        return mapper.toVerifyEmailResponse(verifyEmailUseCase.verify(request.token()));
    }

    /**
     * Public: asks for the reset link. It answers 202 whether the address exists or not,
     * so the request never reveals which accounts the clinic has.
     */
    @PostMapping("/password/forgot")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public ForgotPasswordResponse forgotPassword(@Valid @RequestBody ForgotPasswordRequest request) {
        requestPasswordResetUseCase.request(
                TenantContext.currentClinicId().orElse(null), request.email());
        return new ForgotPasswordResponse(ForgotPasswordResponse.MESSAGE);
    }

    /**
     * Public: the reset link arrives by mail, so the person that opens it has no session
     * yet. The token is the only credential of this call.
     */
    @PostMapping("/password/reset")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void resetPassword(@Valid @RequestBody ResetPasswordRequest request) {
        resetPasswordUseCase.reset(request.token(), request.newPassword());
    }

    /** Changes the own password with the session open; it asks for the current one. */
    @PutMapping("/password")
    public ChangePasswordResponse changePassword(@Valid @RequestBody ChangePasswordRequest request) {
        var token = changePasswordUseCase.change(
                currentUser.clinicId(), currentUser.userId(), request.currentPassword(), request.newPassword());
        return new ChangePasswordResponse(token.token());
    }

    /**
     * First step of the email-code change: with the session open, the current password and
     * an available mailbox, a six-digit code reaches the account by mail.
     */
    @PostMapping("/password/code")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void requestPasswordChangeCode(@Valid @RequestBody PasswordChangeCodeRequest request) {
        requestPasswordChangeCodeUseCase.request(
                currentUser.clinicId(), currentUser.userId(), request.currentPassword());
    }

    /**
     * Second step: the mailed code and the new password. It answers the replacement session
     * token, exactly like the change with the session open.
     */
    @PostMapping("/password/code/confirm")
    public ChangePasswordResponse confirmPasswordChangeCode(
            @Valid @RequestBody ConfirmPasswordChangeCodeRequest request) {
        var token = confirmPasswordChangeCodeUseCase.confirm(
                currentUser.clinicId(), currentUser.userId(), request.code(), request.newPassword());
        return new ChangePasswordResponse(token.token());
    }
}
