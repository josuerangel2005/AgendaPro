package co.edu.unipamplona.villadent.modules.users.domain.ports.drivers;

import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.IssuedToken;

/**
 * Second step of the email-code flow: consume the code mailed to the account and store
 * the new password, exactly like the change with the session open.
 */
public interface ConfirmPasswordChangeCodeUseCase {

    /**
     * @throws co.edu.unipamplona.villadent.modules.users.domain.error.InvalidPasswordChangeCodeException
     *     when the code is missing, already used, expired or wrong
     * @throws co.edu.unipamplona.villadent.modules.users.domain.error.InvalidPasswordException
     *     when the new password does not satisfy the policy
     */
    IssuedToken confirm(Long clinicId, Long userId, String code, String newPassword);
}
